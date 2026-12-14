package com.citedagent.core.controller;

import com.citedagent.core.dto.CreateShipmentRequest;
import com.citedagent.core.dto.ShipmentResponse;
import com.citedagent.core.service.ShipmentService;
import com.citedagent.core.service.ShipmentService.DispatchResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v2/warehouse/shipments")
@Tag(
    name = "Warehouse Shipments (WRITE + READ)",
    description = "Protected shipment dispatch endpoint enforcing X-Idempotency-Key and RBAC role"
)
public class WarehouseShipmentController {

    private final ShipmentService shipmentService;

    public WarehouseShipmentController(ShipmentService shipmentService) {
        this.shipmentService = shipmentService;
    }

    @PostMapping
    @Operation(summary = "Dispatch a replacement shipment (WRITE, requires X-Idempotency-Key)")
    public ResponseEntity<ShipmentResponse> createShipment(
        @RequestHeader(value = "X-Idempotency-Key") String idempotencyKey,
        @RequestHeader(value = "X-Actor-Sub", required = false, defaultValue = "dev_admin") String actorSub,
        @RequestHeader(value = "X-Actor-Role", required = false, defaultValue = "") String actorRole,
        @Valid @RequestBody CreateShipmentRequest request
    ) {
        DispatchResult result = shipmentService.dispatchShipment(
            request,
            idempotencyKey,
            actorSub,
            actorRole
        );

        ResponseEntity.BodyBuilder builder = ResponseEntity.status(HttpStatus.CREATED);
        if (result.replayed()) {
            builder.header("X-Idempotent-Replay", "true");
        }
        return builder.body(result.response());
    }

    @GetMapping("/{orderNumber}")
    @Operation(summary = "List dispatched shipments for an order")
    public List<ShipmentResponse> getShipmentsByOrder(@PathVariable String orderNumber) {
        return shipmentService.getShipmentsForOrder(orderNumber);
    }
}
