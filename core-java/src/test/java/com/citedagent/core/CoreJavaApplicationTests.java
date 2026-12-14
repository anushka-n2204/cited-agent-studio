package com.citedagent.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.citedagent.core.repository.CustomerOrderRepository;
import com.citedagent.core.repository.WarehouseInventoryRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class CoreJavaApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private CustomerOrderRepository orderRepository;

    @Autowired
    private WarehouseInventoryRepository inventoryRepository;

    @Test
    void contextLoadsAndSeedsEnterpriseDomainData() {
        assertThat(orderRepository.findByOrderNumber("ORD-8821")).isPresent();
        assertThat(inventoryRepository.findByWarehouseCodeAndSku("WH-EAST", "ITEM-402")).isPresent();
    }

    @Test
    void healthEndpointsReturnAliveAndReady() throws Exception {
        mockMvc.perform(get("/health/live"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("alive"))
            .andExpect(jsonPath("$.service").value("cited-core-java"));

        mockMvc.perform(get("/health/ready"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ready"))
            .andExpect(jsonPath("$.database").value("ok"));
    }
}
