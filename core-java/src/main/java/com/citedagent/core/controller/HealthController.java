package com.citedagent.core.controller;

import java.sql.Connection;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import javax.sql.DataSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Consistent `/health/live` and `/health/ready` probes aligned with Section 5 of BLUEPRINT.md. */
@RestController
@RequestMapping("/health")
public class HealthController {

    private final DataSource dataSource;

    public HealthController(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @GetMapping("/live")
    public Map<String, Object> live() {
        return Map.of(
            "status", "alive",
            "service", "cited-core-java",
            "timestamp", OffsetDateTime.now(ZoneOffset.UTC)
        );
    }

    @GetMapping("/ready")
    public ResponseEntity<Map<String, Object>> ready() {
        try (Connection conn = dataSource.getConnection()) {
            boolean valid = conn.isValid(2);
            if (!valid) {
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(
                    Map.of(
                        "status", "degraded",
                        "service", "cited-core-java",
                        "database", "connection invalid",
                        "timestamp", OffsetDateTime.now(ZoneOffset.UTC)
                    )
                );
            }
            return ResponseEntity.ok(
                Map.of(
                    "status", "ready",
                    "service", "cited-core-java",
                    "database", "ok",
                    "timestamp", OffsetDateTime.now(ZoneOffset.UTC)
                )
            );
        } catch (SQLException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(
                Map.of(
                    "status", "degraded",
                    "service", "cited-core-java",
                    "database", ex.getMessage(),
                    "timestamp", OffsetDateTime.now(ZoneOffset.UTC)
                )
            );
        }
    }
}
