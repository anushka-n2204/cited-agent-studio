package com.citedagent.core;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Info;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
@OpenAPIDefinition(
    info = @Info(
        title = "Cited Agent Studio - Core Domain Microservice",
        version = "0.1.0",
        description = "Enterprise transactional order and warehouse inventory service."
    )
)
public class CoreJavaApplication {

    public static void main(String[] args) {
        SpringApplication.run(CoreJavaApplication.class, args);
    }
}
