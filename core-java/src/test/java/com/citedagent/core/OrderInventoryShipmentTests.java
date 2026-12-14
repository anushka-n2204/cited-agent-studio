package com.citedagent.core;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.citedagent.core.domain.WarehouseInventory;
import com.citedagent.core.repository.WarehouseInventoryRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class OrderInventoryShipmentTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private WarehouseInventoryRepository inventoryRepository;

    private static final String VALID_SHIPMENT_JSON = """
        {
          "orderNumber": "ORD-8821",
          "recipientName": "Jane Doe",
          "sku": "ITEM-402",
          "qty": 1,
          "warehouse": "WH-EAST"
        }
        """;

    @Test
    void readOrderAndInventoryEndpointsReturnSeededData() throws Exception {
        mockMvc
            .perform(get("/api/v1/orders/ORD-8821"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.orderNumber").value("ORD-8821"))
            .andExpect(jsonPath("$.customerName").value("Jane Doe"))
            .andExpect(jsonPath("$.within30DayWindow").value(true))
            .andExpect(jsonPath("$.requiresHighValueApproval").value(true));

        mockMvc
            .perform(get("/api/v1/orders/ORD-MISSING"))
            .andExpect(status().isNotFound());

        mockMvc
            .perform(get("/api/v1/inventory").param("sku", "ITEM-402"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(2))))
            .andExpect(jsonPath("$[0].sku").value("ITEM-402"));
    }

    @Test
    void writeEndpointRequiresIdempotencyKeyAndAuthorizedRole() throws Exception {
        // Missing X-Idempotency-Key -> 400 Bad Request
        mockMvc
            .perform(
                post("/api/v2/warehouse/shipments")
                    .header("X-Actor-Role", "dev_admin")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(VALID_SHIPMENT_JSON)
            )
            .andExpect(status().isBadRequest());

        // Unauthorized role -> 403 Forbidden
        mockMvc
            .perform(
                post("/api/v2/warehouse/shipments")
                    .header("X-Idempotency-Key", "wf-test-unauth-1")
                    .header("X-Actor-Role", "viewer")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(VALID_SHIPMENT_JSON)
            )
            .andExpect(status().isForbidden());
    }

    @Test
    void writeEndpointEnforcesIdempotencyReplayAndConflictDetection() throws Exception {
        // First dispatch succeeds and decrements WH-EAST stock from 4 -> 3
        mockMvc
            .perform(
                post("/api/v2/warehouse/shipments")
                    .header("X-Idempotency-Key", "wf-8821-step-5")
                    .header("X-Actor-Sub", "dev_admin")
                    .header("X-Actor-Role", "dev_admin")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(VALID_SHIPMENT_JSON)
            )
            .andExpect(status().isCreated())
            .andExpect(header().doesNotExist("X-Idempotent-Replay"))
            .andExpect(jsonPath("$.orderNumber").value("ORD-8821"))
            .andExpect(jsonPath("$.status").value("DISPATCHED"))
            .andExpect(jsonPath("$.idempotencyKey").value("wf-8821-step-5"));

        WarehouseInventory afterFirst = inventoryRepository
            .findByWarehouseCodeAndSku("WH-EAST", "ITEM-402")
            .orElseThrow();
        org.assertj.core.api.Assertions.assertThat(afterFirst.getAvailableQty()).isEqualTo(3);

        // Retry with same X-Idempotency-Key & same payload -> replayed 201 without double decrement
        mockMvc
            .perform(
                post("/api/v2/warehouse/shipments")
                    .header("X-Idempotency-Key", "wf-8821-step-5")
                    .header("X-Actor-Sub", "dev_admin")
                    .header("X-Actor-Role", "dev_admin")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(VALID_SHIPMENT_JSON)
            )
            .andExpect(status().isCreated())
            .andExpect(header().string("X-Idempotent-Replay", "true"))
            .andExpect(jsonPath("$.idempotencyKey").value("wf-8821-step-5"));

        WarehouseInventory afterReplay = inventoryRepository
            .findByWarehouseCodeAndSku("WH-EAST", "ITEM-402")
            .orElseThrow();
        org.assertj.core.api.Assertions.assertThat(afterReplay.getAvailableQty()).isEqualTo(3);

        // Reuse same X-Idempotency-Key with modified payload -> 409 Conflict
        String differentPayload = VALID_SHIPMENT_JSON.replace("\"qty\": 1", "\"qty\": 2");
        mockMvc
            .perform(
                post("/api/v2/warehouse/shipments")
                    .header("X-Idempotency-Key", "wf-8821-step-5")
                    .header("X-Actor-Sub", "dev_admin")
                    .header("X-Actor-Role", "dev_admin")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(differentPayload)
            )
            .andExpect(status().isConflict());
    }
}
