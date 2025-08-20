package com.loadtest.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@RestController
@RequestMapping("/v1/resource")
public class ResourceController {
    
    private final Map<Long, Object> storage = new ConcurrentHashMap<>();
    private final AtomicLong counter = new AtomicLong(0);
    
    @GetMapping
    public ResponseEntity<?> getResource(@RequestParam Long id) {
        Object resource = storage.get(id);
        if (resource != null) {
            return ResponseEntity.ok(Map.of("id", id, "data", resource));
        }
        return ResponseEntity.ok(Map.of("id", id, "data", "generated_data_" + id));
    }
    
    @PostMapping
    public ResponseEntity<?> createResource(@RequestBody Map<String, Object> body) {
        long id = counter.incrementAndGet();
        storage.put(id, body);
        return ResponseEntity.ok(Map.of("id", id, "data", body, "status", "created"));
    }
    
    @PutMapping("/{id}")
    public ResponseEntity<?> updateResource(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        storage.put(id, body);
        return ResponseEntity.ok(Map.of("id", id, "data", body, "status", "updated"));
    }
}