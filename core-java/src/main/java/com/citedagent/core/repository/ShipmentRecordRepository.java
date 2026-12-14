package com.citedagent.core.repository;

import com.citedagent.core.domain.ShipmentRecord;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShipmentRecordRepository extends JpaRepository<ShipmentRecord, UUID> {
    List<ShipmentRecord> findByOrderNumberOrderByCreatedAtDesc(String orderNumber);
}
