package com.citedagent.core.service;

import com.citedagent.core.domain.CustomerOrder;
import com.citedagent.core.domain.IdempotencyRecord;
import com.citedagent.core.domain.OrderStatus;
import com.citedagent.core.domain.ShipmentRecord;
import com.citedagent.core.domain.WarehouseInventory;
import com.citedagent.core.dto.CreateShipmentRequest;
import com.citedagent.core.dto.ShipmentResponse;
import com.citedagent.core.exception.ApiDomainException;
import com.citedagent.core.repository.CustomerOrderRepository;
import com.citedagent.core.repository.IdempotencyRecordRepository;
import com.citedagent.core.repository.ShipmentRecordRepository;
import com.citedagent.core.repository.WarehouseInventoryRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ShipmentService {

    private static final String SHIPMENT_ENDPOINT = "POST /api/v2/warehouse/shipments";
    private static final Set<String> ALLOWED_WRITE_ROLES = Set.of(
        "dev_admin",
        "ops_supervisor",
        "admin"
    );

    private final CustomerOrderRepository orderRepository;
    private final WarehouseInventoryRepository inventoryRepository;
    private final ShipmentRecordRepository shipmentRepository;
    private final IdempotencyRecordRepository idempotencyRepository;
    private final ObjectMapper objectMapper;

    public ShipmentService(
        CustomerOrderRepository orderRepository,
        WarehouseInventoryRepository inventoryRepository,
        ShipmentRecordRepository shipmentRepository,
        IdempotencyRecordRepository idempotencyRepository,
        ObjectMapper objectMapper
    ) {
        this.orderRepository = orderRepository;
        this.inventoryRepository = inventoryRepository;
        this.shipmentRepository = shipmentRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.objectMapper = objectMapper;
    }

    public record DispatchResult(ShipmentResponse response, boolean replayed) {}

    @Transactional
    public DispatchResult dispatchShipment(
        CreateShipmentRequest request,
        String idempotencyKey,
        String actorSub,
        String actorRole
    ) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new ApiDomainException(
                HttpStatus.BAD_REQUEST,
                "X-Idempotency-Key header must not be blank"
            );
        }

        String normalizedRole = actorRole == null ? "" : actorRole.trim().toLowerCase();
        if (!ALLOWED_WRITE_ROLES.contains(normalizedRole)) {
            throw new ApiDomainException(
                HttpStatus.FORBIDDEN,
                "Insufficient permissions to dispatch warehouse shipments; requires dev_admin or ops_supervisor role"
            );
        }

        String normalizedKey = idempotencyKey.trim();
        String requestHash = hashRequest(request);

        Optional<IdempotencyRecord> existingKey = idempotencyRepository.findById(normalizedKey);
        if (existingKey.isPresent()) {
            IdempotencyRecord prior = existingKey.get();
            if (!prior.getRequestHash().equals(requestHash)) {
                throw new ApiDomainException(
                    HttpStatus.CONFLICT,
                    "X-Idempotency-Key was already used with a different request payload"
                );
            }
            return new DispatchResult(deserializeResponse(prior.getResponseBody()), true);
        }

        CustomerOrder order = orderRepository
            .findByOrderNumber(request.orderNumber())
            .orElseThrow(() ->
                new ApiDomainException(
                    HttpStatus.NOT_FOUND,
                    "Order not found: " + request.orderNumber()
                )
            );

        WarehouseInventory inventory = inventoryRepository
            .findByWarehouseCodeAndSku(request.warehouse(), request.sku())
            .orElseThrow(() ->
                new ApiDomainException(
                    HttpStatus.NOT_FOUND,
                    "Inventory record not found for warehouse "
                        + request.warehouse()
                        + " and SKU "
                        + request.sku()
                )
            );

        if (inventory.getAvailableQty() < request.qty()) {
            throw new ApiDomainException(
                HttpStatus.CONFLICT,
                "Insufficient available stock in "
                    + request.warehouse()
                    + " for SKU "
                    + request.sku()
            );
        }

        inventory.setAvailableQty(inventory.getAvailableQty() - request.qty());
        inventory.setReservedQty(inventory.getReservedQty() + request.qty());
        inventoryRepository.save(inventory);

        order.setStatus(OrderStatus.DISPATCHED);
        orderRepository.save(order);

        String shipmentNumber =
            "SHP-" + request.orderNumber() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String actor = (actorSub == null || actorSub.isBlank()) ? "dev_admin" : actorSub.trim();

        ShipmentRecord savedShipment = shipmentRepository.save(
            new ShipmentRecord(
                shipmentNumber,
                request.orderNumber(),
                request.recipientName(),
                request.sku(),
                request.qty(),
                request.warehouse(),
                "DISPATCHED",
                actor,
                normalizedKey
            )
        );

        ShipmentResponse responseDto = ShipmentResponse.from(savedShipment);
        idempotencyRepository.save(
            new IdempotencyRecord(
                normalizedKey,
                SHIPMENT_ENDPOINT,
                requestHash,
                HttpStatus.CREATED.value(),
                serializeResponse(responseDto)
            )
        );

        return new DispatchResult(responseDto, false);
    }

    @Transactional(readOnly = true)
    public List<ShipmentResponse> getShipmentsForOrder(String orderNumber) {
        return shipmentRepository
            .findByOrderNumberOrderByCreatedAtDesc(orderNumber)
            .stream()
            .map(ShipmentResponse::from)
            .toList();
    }

    private String hashRequest(CreateShipmentRequest request) {
        String canonical = String.join(
            "|",
            request.orderNumber(),
            request.recipientName(),
            request.sku(),
            String.valueOf(request.qty()),
            request.warehouse()
        );
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private String serializeResponse(ShipmentResponse response) {
        try {
            return objectMapper.writeValueAsString(response);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize shipment response", ex);
        }
    }

    private ShipmentResponse deserializeResponse(String json) {
        try {
            return objectMapper.readValue(json, ShipmentResponse.class);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to deserialize cached idempotent response", ex);
        }
    }
}
