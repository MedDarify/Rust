package main

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type visits struct{ db *gorm.DB }

func (v visits) health(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"ok": true}) }

func (v visits) list(c *gin.Context) {
	day, err := time.Parse(time.DateOnly, c.Query("day"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Check the day."})
		return
	}
	found := []Visit{}
	if err := v.db.WithContext(c).Where("day = ?", day).Order("slot").Find(&found).Error; err != nil {
		c.AbortWithError(http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, found)
}

func (v visits) book(c *gin.Context) {
	var b Booking
	if err := c.ShouldBindJSON(&b); err != nil || strings.TrimSpace(b.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Check the day, the slot and the name."})
		return
	}
	visit := Visit{Day: b.Day, Slot: *b.Slot, Name: strings.TrimSpace(b.Name)}
	err := v.db.WithContext(c).Create(&visit).Error
	switch {
	case errors.Is(err, gorm.ErrDuplicatedKey):
		c.JSON(http.StatusConflict, gin.H{"message": "This time is taken."})
	case err != nil:
		c.AbortWithError(http.StatusInternalServerError, err)
	default:
		c.JSON(http.StatusCreated, visit)
	}
}
