import { createCircuitBreaker } from "../../utils/circuitBreaker";

describe("Circuit Breaker Unit Tests", () => {
  it("executes successfully when upstream function resolves", async () => {
    const mockService = jest.fn().mockResolvedValue({ status: "ok" });
    const breaker = createCircuitBreaker(mockService, "TestServiceOK", {
      timeout: 1000,
      errorThresholdPercentage: 50,
      resetTimeout: 200,
    });

    const result = await breaker.fire();
    expect(result).toEqual({ status: "ok" });
    expect(breaker.opened).toBe(false);
  });

  it("trips open after reaching errorThresholdPercentage and fast-fails", async () => {
    const mockFailingService = jest.fn().mockRejectedValue(new Error("Upstream 500 error"));
    const breaker = createCircuitBreaker(mockFailingService, "TestServiceFail", {
      timeout: 500,
      errorThresholdPercentage: 50,
      resetTimeout: 300,
    });

    // Fire failures
    for (let i = 0; i < 5; i++) {
      try {
        await breaker.fire();
      } catch {
        // expected failure
      }
    }

    expect(breaker.opened).toBe(true);

    // Fast-fail attempt while OPEN
    await expect(breaker.fire()).rejects.toThrow();
  });
});
