package com.citedagent.core.dto;

import com.citedagent.core.domain.WarehouseInventory;

public record InventoryResponse(
    String warehouseCode,
    String sku,
    int availableQty,
    int reservedQty,
    String slaCutoff
) {
    public static InventoryResponse from(WarehouseInventory entity) {
        return new InventoryResponse(
            entity.getWarehouseCode(),
            entity.getSku(),
            entity.getAvailableQty(),
            entity.getReservedQty(),
            entity.getSlaCutoff()
        );
    }
}
