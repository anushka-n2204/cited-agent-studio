package com.citedagent.core.dto;

import com.citedagent.core.domain.CustomerOrder;
import com.citedagent.core.domain.OrderStatus;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

public record OrderResponse(
    String orderNumber,
    String customerName,
    String customerEmail,
    String sku,
    int quantity,
    BigDecimal totalAmount,
    OrderStatus status,
    OffsetDateTime deliveredAt,
    long daysSinceDelivery,
    boolean within30DayWindow,
    boolean requiresHighValueApproval
) {
    public static OrderResponse from(CustomerOrder order) {
        long days = 0L;
        if (order.getDeliveredAt() != null) {
            days = Math.max(
                0L,
                ChronoUnit.DAYS.between(order.getDeliveredAt(), OffsetDateTime.now(ZoneOffset.UTC))
            );
        }
        boolean within30 = order.getDeliveredAt() != null && days <= 30;
        boolean highValue = order.getTotalAmount().compareTo(new BigDecimal("500.00")) > 0;
        return new OrderResponse(
            order.getOrderNumber(),
            order.getCustomerName(),
            order.getCustomerEmail(),
            order.getSku(),
            order.getQuantity(),
            order.getTotalAmount(),
            order.getStatus(),
            order.getDeliveredAt(),
            days,
            within30,
            highValue
        );
    }
}
