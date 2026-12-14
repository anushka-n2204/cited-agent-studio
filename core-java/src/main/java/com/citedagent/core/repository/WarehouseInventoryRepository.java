package com.citedagent.core.repository;

import com.citedagent.core.domain.WarehouseInventory;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WarehouseInventoryRepository extends JpaRepository<WarehouseInventory, UUID> {
    List<WarehouseInventory> findBySkuOrderByWarehouseCodeAsc(String sku);

    Optional<WarehouseInventory> findByWarehouseCodeAndSku(String warehouseCode, String sku);
}
