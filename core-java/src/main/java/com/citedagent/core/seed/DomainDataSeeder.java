package com.citedagent.core.seed;

import com.citedagent.core.domain.CustomerOrder;
import com.citedagent.core.domain.OrderStatus;
import com.citedagent.core.domain.WarehouseInventory;
import com.citedagent.core.repository.CustomerOrderRepository;
import com.citedagent.core.repository.WarehouseInventoryRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/** Seeds deterministic enterprise sample orders and warehouse stock if empty. */
@Component
public class DomainDataSeeder implements CommandLineRunner {

    private final CustomerOrderRepository orderRepository;
    private final WarehouseInventoryRepository inventoryRepository;

    public DomainDataSeeder(
        CustomerOrderRepository orderRepository,
        WarehouseInventoryRepository inventoryRepository
    ) {
        this.orderRepository = orderRepository;
        this.inventoryRepository = inventoryRepository;
    }

    @Override
    public void run(String... args) {
        if (orderRepository.count() == 0) {
            OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
            orderRepository.save(
                new CustomerOrder(
                    "ORD-8821",
                    "Jane Doe",
                    "jane.doe@example.com",
                    "ITEM-402",
                    1,
                    new BigDecimal("649.00"),
                    OrderStatus.DELIVERED,
                    now.minusDays(12)
                )
            );
            orderRepository.save(
                new CustomerOrder(
                    "ORD-8822",
                    "Marcus Chen",
                    "marcus.chen@example.com",
                    "ITEM-405",
                    2,
                    new BigDecimal("180.00"),
                    OrderStatus.DELIVERED,
                    now.minusDays(42)
                )
            );
        }

        if (inventoryRepository.count() == 0) {
            inventoryRepository.save(new WarehouseInventory("WH-EAST", "ITEM-402", 4, 0, "16:00 EST"));
            inventoryRepository.save(new WarehouseInventory("WH-CENTRAL", "ITEM-402", 2, 0, "15:30 CST"));
            inventoryRepository.save(new WarehouseInventory("WH-EAST", "ITEM-405", 9, 1, "16:00 EST"));
        }
    }
}
