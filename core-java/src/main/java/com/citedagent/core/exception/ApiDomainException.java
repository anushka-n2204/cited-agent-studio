package com.citedagent.core.exception;

import org.springframework.http.HttpStatus;

public class ApiDomainException extends RuntimeException {

    private final HttpStatus status;

    public ApiDomainException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }
}
