package com.citedagent.core.dto;

import com.citedagent.core.domain.ShipmentRecord;
import java.time.OffsetDateTime;

public record ShipmentResponse(
    String shipmentNumber,
    String orderNumber,
    String recipientName,
    String sku,
    int qty,
    String warehouse,
    String status,
    String requestedBy,
    String idempotencyKey,
    OffsetDateTime createdAt
) {
    public static ShipmentResponse from(ShipmentRecord record) {
        return new ShipmentResponse(
            record.getShipmentNumber(),
            record.getOrderNumber(),
            record.getRecipientName(),
            record.getSku(),
            record.getQuantity(),
            record.getWarehouseCode(),
            record.getStatus(),
            record.getRequestedBy(),
            record.getIdempotencyKey(),
            record.getCreatedAt()
        );
    }
}
