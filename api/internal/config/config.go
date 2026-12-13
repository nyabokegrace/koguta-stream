package config

import (
	"log"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Port                   string
	Env                    string
	FrontendURL            string
	DatabaseURL            string
	JWTSecret              string
	CookieDomain           string
	CookieSecure           bool
	BunnyLibraryID         string
	BunnyAPIKey            string
	BunnyTokenSecurityKey  string
	BunnyWebhookSecret     string
	PaystackSecretKey      string
	PaystackPublicKey      string
	PaystackCallbackURL    string
}

func Load() *Config {
	// Load .env if present (ignore error in production environments where env vars are injected)
	_ = godotenv.Load()

	cfg := &Config{
		Port:                  getEnv("PORT", "8080"),
		Env:                   getEnv("ENV", "development"),
		FrontendURL:           strings.TrimRight(getEnv("FRONTEND_URL", "http://localhost:5173"), "/"),
		DatabaseURL:           os.Getenv("DATABASE_URL"),
		JWTSecret:             getEnv("JWT_SECRET", "dev-insecure-secret-change-me"),
		CookieDomain:          os.Getenv("COOKIE_DOMAIN"),
		CookieSecure:          strings.EqualFold(getEnv("COOKIE_SECURE", "false"), "true"),
		BunnyLibraryID:        getEnv("BUNNY_LIBRARY_ID", "633941"),
		BunnyAPIKey:           os.Getenv("BUNNY_API_KEY"),
		BunnyTokenSecurityKey: os.Getenv("BUNNY_TOKEN_SECURITY_KEY"),
		BunnyWebhookSecret:    os.Getenv("BUNNY_WEBHOOK_SECRET"),
		PaystackSecretKey:     os.Getenv("PAYSTACK_SECRET_KEY"),
		PaystackPublicKey:     os.Getenv("PAYSTACK_PUBLIC_KEY"),
		PaystackCallbackURL:   os.Getenv("PAYSTACK_CALLBACK_URL"),
	}

	if cfg.PaystackCallbackURL == "" {
		cfg.PaystackCallbackURL = cfg.FrontendURL + "/dashboard?payment=verify"
	}

	if cfg.Env == "production" {
		cfg.CookieSecure = true
		if cfg.JWTSecret == "dev-insecure-secret-change-me" {
			log.Fatal("JWT_SECRET must be set in production")
		}
	}

	if cfg.DatabaseURL == "" {
		log.Fatal("DATABASE_URL environment variable is required")
	}

	return cfg
}

func getEnv(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
