package handlers

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha512"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/nyabokegrace/koguta-stream/api/internal/config"
)

func TestVerifyPaystackSignature(t *testing.T) {
	secret := "sk_test_secret_123"
	body := []byte(`{"event":"charge.success","data":{"reference":"KGT-123","status":"success"}}`)

	mac := hmac.New(sha512.New, []byte(secret))
	mac.Write(body)
	validSig := hex.EncodeToString(mac.Sum(nil))

	if !VerifyPaystackSignature(body, validSig, secret) {
		t.Fatal("expected valid Paystack signature to pass")
	}
	if VerifyPaystackSignature(body, "tampered-signature", secret) {
		t.Fatal("expected invalid Paystack signature to fail")
	}
	if VerifyPaystackSignature(body, validSig, "") {
		t.Fatal("expected empty secret to fail")
	}
}

func TestPaystackWebhookSignatureEnforcement(t *testing.T) {
	gin.SetMode(gin.TestMode)
	secret := "sk_test_webhook_secret"
	handler := NewPaymentsHandler(nil, &config.Config{PaystackSecretKey: secret})

	router := gin.New()
	router.POST("/api/webhooks/paystack", handler.PaystackWebhook)

	body := []byte(`{"event":"charge.pending","data":{"reference":"KGT-999","status":"pending"}}`)

	// Missing / invalid signature -> 401
	reqBad := httptest.NewRequest(http.MethodPost, "/api/webhooks/paystack", bytes.NewReader(body))
	reqBad.Header.Set("x-paystack-signature", "invalid-signature")
	recBad := httptest.NewRecorder()
	router.ServeHTTP(recBad, reqBad)
	if recBad.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for invalid signature, got %d", recBad.Code)
	}

	// Valid HMAC-SHA512 signature -> 200
	mac := hmac.New(sha512.New, []byte(secret))
	mac.Write(body)
	validSig := hex.EncodeToString(mac.Sum(nil))

	reqOK := httptest.NewRequest(http.MethodPost, "/api/webhooks/paystack", bytes.NewReader(body))
	reqOK.Header.Set("x-paystack-signature", validSig)
	recOK := httptest.NewRecorder()
	router.ServeHTTP(recOK, reqOK)
	if recOK.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid signature, got %d", recOK.Code)
	}
}

func TestExtractAndBuildYouTubeEmbedURL(t *testing.T) {
	cases := []struct {
		input string
		id    string
	}{
		{"https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"},
		{"https://youtu.be/dQw4w9WgXcQ?si=abc123", "dQw4w9WgXcQ"},
		{"https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0", "dQw4w9WgXcQ"},
		{"https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"},
		{"https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"},
		{"dQw4w9WgXcQ", "dQw4w9WgXcQ"},
	}

	for _, tc := range cases {
		id, embed, ok := BuildYouTubeEmbedURL(tc.input)
		if !ok || id != tc.id {
			t.Fatalf("input %q: expected id=%q ok=true, got id=%q ok=%v", tc.input, tc.id, id, ok)
		}
		wantEmbed := "https://www.youtube-nocookie.com/embed/" + tc.id + "?rel=0&modestbranding=1"
		if embed != wantEmbed {
			t.Fatalf("input %q: expected embed %q, got %q", tc.input, wantEmbed, embed)
		}
	}

	invalid := []string{"", "not-a-url", "https://vimeo.com/123456789", "https://youtube.com/watch?v=short", "https://example.com/watch?v=dQw4w9WgXcQ"}
	for _, in := range invalid {
		if _, _, ok := BuildYouTubeEmbedURL(in); ok {
			t.Fatalf("expected %q to be invalid", in)
		}
	}
}
