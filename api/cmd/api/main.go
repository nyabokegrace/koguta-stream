package main

import (
	"context"
	"log"
	"net/http"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/nyabokegrace/koguta-stream/api/internal/config"
	"github.com/nyabokegrace/koguta-stream/api/internal/database"
	"github.com/nyabokegrace/koguta-stream/api/internal/handlers"
	"github.com/nyabokegrace/koguta-stream/api/internal/middleware"
)

func main() {
	cfg := config.Load()

	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	db, err := database.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("Failed to connect to Neon PostgreSQL: %v", err)
	}
	defer db.Close()
	log.Println("Connected to Neon PostgreSQL successfully")

	r := gin.Default()

	// CORS configured for credentials (HttpOnly JWT cookie)
	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{cfg.FrontendURL},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	// Handlers
	authHandler := handlers.NewAuthHandler(db, cfg)
	unitsHandler := handlers.NewUnitsHandler(db, cfg)
	adminHandler := handlers.NewAdminHandler(db, cfg)
	paymentsHandler := handlers.NewPaymentsHandler(db, cfg)

	// Health check
	r.GET("/api/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "ok",
			"service": "koguta-stream-api",
			"time":    time.Now().UTC(),
		})
	})

	api := r.Group("/api")
	{
		// Public catalog for landing page
		api.GET("/public/units", unitsHandler.ListPublicUnits)

		// Auth endpoints
		auth := api.Group("/auth")
		{
			auth.POST("/register", authHandler.Register)
			auth.POST("/login", authHandler.Login)
			auth.POST("/logout", authHandler.Logout)
			auth.GET("/me", middleware.AuthRequired(db, cfg), authHandler.Me)
		}

		// Public webhooks (verified via HMAC-SHA512)
		webhooks := api.Group("/webhooks")
		{
			webhooks.POST("/paystack", paymentsHandler.PaystackWebhook)
		}

		// Authenticated Student & Admin routes
		protected := api.Group("")
		protected.Use(middleware.AuthRequired(db, cfg))
		{
			// Units catalog & student enrollment dashboard
			protected.GET("/units", unitsHandler.ListUnits)

			// Unit lessons & playback (requires active enrollment expires_at > NOW())
			protected.GET("/units/:unitId/lessons", middleware.UnitAccessRequired(db), unitsHandler.ListUnitLessons)
			protected.GET("/lessons/:lessonId/play", middleware.UnitAccessRequired(db), unitsHandler.PlayLesson)
			protected.POST("/lessons/:lessonId/progress", middleware.UnitAccessRequired(db), unitsHandler.UpdateLessonProgress)

			// Paystack KES / M-PESA payments
			protected.POST("/payments/initialize", paymentsHandler.InitializePayment)
			protected.POST("/payments/verify/:reference", paymentsHandler.VerifyPayment)
			protected.GET("/payments/verify/:reference", paymentsHandler.VerifyPayment)

			// Admin Portal endpoints
			admin := protected.Group("/admin")
			admin.Use(middleware.AdminRequired())
			{
				admin.GET("/units", adminHandler.ListUnits)
				admin.POST("/units", adminHandler.CreateUnit)
				admin.PUT("/units/:unitId", adminHandler.UpdateUnit)
				admin.PATCH("/units/:unitId", adminHandler.UpdateUnit)

				admin.GET("/lessons", adminHandler.ListLessons)
				admin.POST("/lessons", adminHandler.CreateLesson)
				admin.DELETE("/lessons/:lessonId", adminHandler.DeleteLesson)

				admin.GET("/students", adminHandler.SearchStudents)
				admin.GET("/enrollments", adminHandler.ListEnrollments)
				admin.POST("/enrollments/grant", adminHandler.GrantEnrollment)
				admin.POST("/enrollments/revoke", adminHandler.RevokeEnrollment)
				admin.DELETE("/enrollments/:enrollmentId", adminHandler.DeleteEnrollment)
			}
		}
	}

	addr := ":" + cfg.Port
	log.Printf("Koguta Stream API listening on %s", addr)
	if err := r.Run(addr); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
