package handlers

import (
	"crypto/hmac"
	"crypto/sha256"
	"crypto/sha512"
	"encoding/hex"
	"strings"
	"testing"
)

func TestGenerateBunnySignedEmbedURL(t *testing.T) {
	libraryID := "633941"
	videoID := "abcd-1234-efgh"
	secret := "my-token-secret"
	expires := int64(1735689600)

	url := GenerateBunnySignedEmbedURL(libraryID, videoID, secret, expires)

	expectedSum := sha256.Sum256([]byte(secret + videoID + "1735689600"))
	expectedToken := hex.EncodeToString(expectedSum[:])

	if !strings.HasPrefix(url, "https://iframe.mediadelivery.net/embed/633941/abcd-1234-efgh?") {
		t.Fatalf("unexpected embed URL prefix: %s", url)
	}
	if !strings.Contains(url, "token="+expectedToken) {
		t.Fatalf("expected token %s in URL %s", expectedToken, url)
	}
	if !strings.Contains(url, "expires=1735689600") {
		t.Fatalf("expected expires param in URL %s", url)
	}
}

func TestGenerateBunnyTUSSignature(t *testing.T) {
	sig := GenerateBunnyTUSSignature("633941", "api-key-xyz", 1735689600, "video-guid-1")
	expectedSum := sha256.Sum256([]byte("633941api-key-xyz1735689600video-guid-1"))
	expected := hex.EncodeToString(expectedSum[:])

	if sig != expected {
		t.Fatalf("expected %s, got %s", expected, sig)
	}
}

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
