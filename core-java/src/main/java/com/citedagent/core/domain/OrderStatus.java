package com.citedagent.core.domain;

/** Lifecycle status for customer orders managed by the core domain service. */
public enum OrderStatus {
    PENDING,
    DELIVERED,
    REPLACEMENT_DRAFTED,
    DISPATCHED,
    CANCELLED
}
