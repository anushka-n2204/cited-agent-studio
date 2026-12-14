package com.citedagent.core.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

public record CreateShipmentRequest(
    @NotBlank(message = "orderNumber is required") String orderNumber,
    @NotBlank(message = "recipientName is required") String recipientName,
    @NotBlank(message = "sku is required") String sku,
    @Min(value = 1, message = "qty must be at least 1")
    @Max(value = 10, message = "qty cannot exceed 10")
    int qty,
    @NotBlank(message = "warehouse is required") String warehouse
) {}
