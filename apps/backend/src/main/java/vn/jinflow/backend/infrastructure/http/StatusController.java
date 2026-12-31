package vn.jinflow.backend.infrastructure.http;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class StatusController {
    @GetMapping(value = "/api/status", produces = MediaType.APPLICATION_JSON_VALUE)
    Status status() {
        return new Status("UP");
    }

    record Status(String status) {}
}
