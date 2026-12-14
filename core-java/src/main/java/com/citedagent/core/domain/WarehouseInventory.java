package com.citedagent.core.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.util.UUID;

@Entity
@Table(
    name = "warehouse_inventory",
    uniqueConstraints = @UniqueConstraint(columnNames = {"warehouse_code", "sku"})
)
public class WarehouseInventory {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "warehouse_code", nullable = false, length = 32)
    private String warehouseCode;

    @Column(name = "sku", nullable = false, length = 64)
    private String sku;

    @Column(name = "available_qty", nullable = false)
    private int availableQty;

    @Column(name = "reserved_qty", nullable = false)
    private int reservedQty;

    @Column(name = "sla_cutoff", nullable = false, length = 32)
    private String slaCutoff;

    protected WarehouseInventory() {}

    public WarehouseInventory(
        String warehouseCode,
        String sku,
        int availableQty,
        int reservedQty,
        String slaCutoff
    ) {
        this.warehouseCode = warehouseCode;
        this.sku = sku;
        this.availableQty = availableQty;
        this.reservedQty = reservedQty;
        this.slaCutoff = slaCutoff;
    }

    public UUID getId() {
        return id;
    }

    public String getWarehouseCode() {
        return warehouseCode;
    }

    public String getSku() {
        return sku;
    }

    public int getAvailableQty() {
        return availableQty;
    }

    public void setAvailableQty(int availableQty) {
        this.availableQty = availableQty;
    }

    public int getReservedQty() {
        return reservedQty;
    }

    public void setReservedQty(int reservedQty) {
        this.reservedQty = reservedQty;
    }

    public String getSlaCutoff() {
        return slaCutoff;
    }
}
