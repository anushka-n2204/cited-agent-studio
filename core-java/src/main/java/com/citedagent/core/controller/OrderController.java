package com.citedagent.core.controller;

import com.citedagent.core.dto.OrderResponse;
import com.citedagent.core.exception.ApiDomainException;
import com.citedagent.core.repository.CustomerOrderRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/orders")
@Tag(name = "Orders (READ)", description = "Read-only CRM order lookup endpoints")
public class OrderController {

    private final CustomerOrderRepository orderRepository;

    public OrderController(CustomerOrderRepository orderRepository) {
        this.orderRepository = orderRepository;
    }

    @GetMapping
    @Operation(summary = "List all customer orders")
    public List<OrderResponse> listOrders() {
        return orderRepository.findAll().stream().map(OrderResponse::from).toList();
    }

    @GetMapping("/{orderNumber}")
    @Operation(summary = "Fetch a single order by orderNumber with 30-day eligibility metadata")
    public OrderResponse getOrder(@PathVariable String orderNumber) {
        return orderRepository
            .findByOrderNumber(orderNumber)
            .map(OrderResponse::from)
            .orElseThrow(() ->
                new ApiDomainException(HttpStatus.NOT_FOUND, "Order not found: " + orderNumber)
            );
    }
}
