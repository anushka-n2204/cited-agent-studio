package com.citedagent.core.controller;

import com.citedagent.core.dto.InventoryResponse;
import com.citedagent.core.repository.WarehouseInventoryRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/inventory")
@Tag(name = "Inventory (READ)", description = "Read-only warehouse stock lookup endpoints")
public class InventoryController {

    private final WarehouseInventoryRepository inventoryRepository;

    public InventoryController(WarehouseInventoryRepository inventoryRepository) {
        this.inventoryRepository = inventoryRepository;
    }

    @GetMapping
    @Operation(summary = "Check warehouse inventory (optionally filtered by SKU)")
    public List<InventoryResponse> listInventory(@RequestParam(required = false) String sku) {
        if (sku != null && !sku.isBlank()) {
            return inventoryRepository
                .findBySkuOrderByWarehouseCodeAsc(sku.trim())
                .stream()
                .map(InventoryResponse::from)
                .toList();
        }
        return inventoryRepository.findAll().stream().map(InventoryResponse::from).toList();
    }

    @GetMapping("/{sku}")
    @Operation(summary = "Check warehouse inventory for a specific SKU")
    public List<InventoryResponse> getInventoryBySku(@PathVariable String sku) {
        return inventoryRepository
            .findBySkuOrderByWarehouseCodeAsc(sku)
            .stream()
            .map(InventoryResponse::from)
            .toList();
    }
}
