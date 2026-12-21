import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyFirestoreRestResponse,
  hasValidFirebaseConfig,
  isOfflineOrUnavailableError,
  shouldReportConfigError,
} from "./firebaseDiagnostics.ts";

describe("firebaseDiagnostics", () => {
  describe("hasValidFirebaseConfig", () => {
    it("accepts a real complete config", () => {
      assert.equal(
        hasValidFirebaseConfig({
          projectId: "fest-management-soft",
          apiKey: "AIzaSyExampleKey123456",
          firestoreDatabaseId: "ai-studio-db-id",
        }),
        true,
      );
    });

    it("rejects missing, blank, or placeholder values", () => {
      assert.equal(hasValidFirebaseConfig(null), false);
      assert.equal(
        hasValidFirebaseConfig({
          projectId: "remixed-project-id",
          apiKey: "AIzaSyExampleKey123456",
          firestoreDatabaseId: "db",
        }),
        false,
      );
      assert.equal(
        hasValidFirebaseConfig({
          projectId: "fest-management-soft",
          apiKey: "YOUR_API_KEY",
          firestoreDatabaseId: "db",
        }),
        false,
      );
      assert.equal(
        hasValidFirebaseConfig({
          projectId: "fest-management-soft",
          apiKey: "AIzaSyExampleKey123456",
          firestoreDatabaseId: "   ",
        }),
        false,
      );
    });
  });

  describe("isOfflineOrUnavailableError", () => {
    it("detects offline and unavailable Firestore errors", () => {
      assert.equal(
        isOfflineOrUnavailableError({
          code: "unavailable",
          message: "The operation could not be completed",
        }),
        true,
      );
      assert.equal(
        isOfflineOrUnavailableError(
          new Error("Failed to get document because the client is offline."),
        ),
        true,
      );
      assert.equal(
        isOfflineOrUnavailableError(
          new Error("FirebaseError: [code=unavailable]: timeout"),
        ),
        true,
      );
    });

    it("ignores unrelated errors", () => {
      assert.equal(
        isOfflineOrUnavailableError(
          new Error("Missing or insufficient permissions."),
        ),
        false,
      );
      assert.equal(isOfflineOrUnavailableError(null), false);
    });
  });

  describe("classifyFirestoreRestResponse", () => {
    it("treats 200 and rules-only 403 as reachable and valid", () => {
      assert.deepEqual(classifyFirestoreRestResponse(200, "{}"), {
        reachable: true,
        configInvalid: false,
      });
      assert.deepEqual(
        classifyFirestoreRestResponse(403, "PERMISSION_DENIED: Missing permissions"),
        { reachable: true, configInvalid: false },
      );
    });

    it("treats missing document 404 as reachable and missing database 404 as invalid config", () => {
      assert.deepEqual(
        classifyFirestoreRestResponse(
          404,
          'Document "projects/p/databases/d/documents/test/connection" not found.',
        ),
        { reachable: true, configInvalid: false },
      );
      assert.deepEqual(
        classifyFirestoreRestResponse(
          404,
          "The database (missing-db) does not exist for project fest-management-soft.",
        ),
        { reachable: false, configInvalid: true },
      );
    });

    it("treats 400 and invalid API key 403 as invalid config", () => {
      assert.deepEqual(classifyFirestoreRestResponse(400, "INVALID_ARGUMENT"), {
        reachable: false,
        configInvalid: true,
      });
      assert.deepEqual(
        classifyFirestoreRestResponse(403, "API key not valid. API_KEY_INVALID"),
        { reachable: false, configInvalid: true },
      );
    });

    it("treats 5xx and rate limits as transient unreachable without blaming config", () => {
      assert.deepEqual(classifyFirestoreRestResponse(503, "Service Unavailable"), {
        reachable: false,
        configInvalid: false,
      });
      assert.deepEqual(classifyFirestoreRestResponse(429, "Quota exceeded"), {
        reachable: false,
        configInvalid: false,
      });
    });
  });

  describe("shouldReportConfigError", () => {
    it("reports config error only when config is missing/invalid or backend rejected it", () => {
      assert.equal(
        shouldReportConfigError({
          configValid: false,
          restCheck: null,
          isOnline: true,
        }),
        true,
      );
      assert.equal(
        shouldReportConfigError({
          configValid: true,
          restCheck: { reachable: false, configInvalid: true },
          isOnline: true,
        }),
        true,
      );
    });

    it("does not report false-positive config error on transient network timeouts", () => {
      assert.equal(
        shouldReportConfigError({
          configValid: true,
          restCheck: { reachable: false, configInvalid: false },
          isOnline: true,
        }),
        false,
      );
      assert.equal(
        shouldReportConfigError({
          configValid: true,
          restCheck: { reachable: true, configInvalid: false },
          isOnline: true,
        }),
        false,
      );
    });
  });
});
