package middleware

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nyabokegrace/koguta-stream/api/internal/config"
	"github.com/nyabokegrace/koguta-stream/api/internal/models"
)

const SessionCookieName = "koguta_session"

type Claims struct {
	UserID    uuid.UUID `json:"user_id"`
	Email     string    `json:"email"`
	Role      string    `json:"role"`
	SessionID string    `json:"session_id"`
	jwt.RegisteredClaims
}

// AuthRequired reads the HttpOnly JWT cookie and verifies that claims.SessionID
// matches users.active_session_id in PostgreSQL to block multi-device account sharing.
func AuthRequired(db *pgxpool.Pool, cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		tokenStr, err := c.Cookie(SessionCookieName)
		if err != nil || tokenStr == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Authentication required",
				"code":  "UNAUTHORIZED",
			})
			return
		}

		claims := &Claims{}
		token, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, errors.New("unexpected signing method")
			}
			return []byte(cfg.JWTSecret), nil
		})
		if err != nil || !token.Valid {
			clearAuthCookie(c, cfg)
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Invalid or expired session",
				"code":  "INVALID_TOKEN",
			})
			return
		}

		var user models.User
		var activeSessionID *string
		err = db.QueryRow(c.Request.Context(), `
			SELECT id, full_name, email, role, active_session_id, created_at, updated_at
			FROM users
			WHERE id = $1
		`, claims.UserID).Scan(
			&user.ID,
			&user.FullName,
			&user.Email,
			&user.Role,
			&activeSessionID,
			&user.CreatedAt,
			&user.UpdatedAt,
		)
		if err != nil {
			clearAuthCookie(c, cfg)
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Account not found",
				"code":  "USER_NOT_FOUND",
			})
			return
		}

		if activeSessionID == nil || *activeSessionID == "" || *activeSessionID != claims.SessionID {
			clearAuthCookie(c, cfg)
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Your account was signed in on another device. Please log in again.",
				"code":  "SESSION_CONFLICT",
			})
			return
		}

		user.ActiveSessionID = *activeSessionID
		c.Set("user", &user)
		c.Set("userID", user.ID)
		c.Next()
	}
}

// AdminRequired ensures the authenticated user has the 'admin' role.
func AdminRequired() gin.HandlerFunc {
	return func(c *gin.Context) {
		user := GetCurrentUser(c)
		if user == nil || user.Role != "admin" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"error": "Administrator access required",
				"code":  "FORBIDDEN",
			})
			return
		}
		c.Next()
	}
}

// UnitAccessRequired ensures the student has a valid, non-expired enrollment (expires_at > NOW())
// for the requested unit (via :unitId param) OR for the specific recording/parent unit
// (via :lessonId param, checking lesson_enrollments OR enrollments). Admins bypass.
func UnitAccessRequired(db *pgxpool.Pool) gin.HandlerFunc {
	return func(c *gin.Context) {
		user := GetCurrentUser(c)
		if user == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Authentication required"})
			return
		}

		var unitID uuid.UUID
		var lessonID uuid.UUID
		var lessonPriceKES int

		if unitIDParam := c.Param("unitId"); unitIDParam != "" {
			parsed, err := uuid.Parse(unitIDParam)
			if err != nil {
				c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{"error": "Invalid unit ID"})
				return
			}
			unitID = parsed
		} else if lessonIDParam := c.Param("lessonId"); lessonIDParam != "" {
			parsedLessonID, err := uuid.Parse(lessonIDParam)
			if err != nil {
				c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{"error": "Invalid lesson ID"})
				return
			}
			lessonID = parsedLessonID
			err = db.QueryRow(c.Request.Context(), `
				SELECT unit_id, price_kes FROM lessons WHERE id = $1
			`, lessonID).Scan(&unitID, &lessonPriceKES)
			if err != nil {
				if errors.Is(err, pgx.ErrNoRows) {
					c.AbortWithStatusJSON(http.StatusNotFound, gin.H{"error": "Lesson not found"})
					return
				}
				c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify lesson"})
				return
			}
		} else {
			c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{"error": "Missing unit or lesson identifier"})
			return
		}

		c.Set("resolvedUnitID", unitID)

		// Administrators can inspect and play all units and lessons
		if user.Role == "admin" {
			c.Next()
			return
		}

		if lessonID != uuid.Nil {
			var hasAccess bool
			err := db.QueryRow(c.Request.Context(), `
				SELECT (
					EXISTS (
						SELECT 1 FROM lesson_enrollments
						WHERE user_id = $1 AND lesson_id = $2
						  AND (expires_at IS NULL OR expires_at > NOW())
					)
					OR EXISTS (
						SELECT 1 FROM enrollments
						WHERE user_id = $1 AND unit_id = $3
						  AND expires_at > NOW()
						  AND (source = 'unit' OR includes_recordings = TRUE)
					)
				)
			`, user.ID, lessonID, unitID).Scan(&hasAccess)
			if err != nil {
				c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify recording access"})
				return
			}
			if !hasAccess {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
					"error":     "You do not have active access to this recording. Please unlock it via M-PESA.",
					"code":      "ENROLLMENT_REQUIRED",
					"unit_id":   unitID,
					"lesson_id": lessonID,
					"price_kes": lessonPriceKES,
				})
				return
			}
			c.Next()
			return
		}

		var enrollmentID uuid.UUID
		err := db.QueryRow(c.Request.Context(), `
			SELECT id
			FROM enrollments
			WHERE user_id = $1 AND unit_id = $2 AND expires_at > NOW()
		`, user.ID, unitID).Scan(&enrollmentID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
					"error":   "You do not have active access to this unit. Please unlock it via M-PESA.",
					"code":    "ENROLLMENT_REQUIRED",
					"unit_id": unitID,
				})
				return
			}
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify unit enrollment"})
			return
		}

		c.Next()
	}
}

func GetCurrentUser(c *gin.Context) *models.User {
	val, exists := c.Get("user")
	if !exists {
		return nil
	}
	user, ok := val.(*models.User)
	if !ok {
		return nil
	}
	return user
}

func clearAuthCookie(c *gin.Context, cfg *config.Config) {
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(SessionCookieName, "", -1, "/", cfg.CookieDomain, cfg.CookieSecure, true)
}
