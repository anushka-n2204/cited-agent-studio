package com.citedagent.core.exception;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ApiDomainException.class)
    public ResponseEntity<Map<String, Object>> handleApiDomain(ApiDomainException ex) {
        return ResponseEntity.status(ex.getStatus()).body(
            Map.of(
                "error", ex.getStatus().getReasonPhrase(),
                "message", ex.getMessage(),
                "status", ex.getStatus().value(),
                "timestamp", OffsetDateTime.now(ZoneOffset.UTC)
            )
        );
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<Map<String, Object>> handleMissingHeader(MissingRequestHeaderException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(
            Map.of(
                "error", "Missing Required Header",
                "message", "Required header '" + ex.getHeaderName() + "' is missing",
                "status", 400,
                "timestamp", OffsetDateTime.now(ZoneOffset.UTC)
            )
        );
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException ex) {
        String details = ex.getBindingResult()
            .getFieldErrors()
            .stream()
            .map(FieldError::getDefaultMessage)
            .collect(Collectors.joining("; "));
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(
            Map.of(
                "error", "Validation Failed",
                "message", details,
                "status", 400,
                "timestamp", OffsetDateTime.now(ZoneOffset.UTC)
            )
        );
    }
}
