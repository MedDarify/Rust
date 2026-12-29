package platform

import "gorm.io/gorm"

// OnlyOnce does something a single time for this database, however often the service starts
// and whatever else happened in the meantime. When it fails, the next try does it again.
func OnlyOnce(db *gorm.DB, name string, do func(tx *gorm.DB) error) error {
	return db.Transaction(func(tx *gorm.DB) error {
		res := tx.Exec("INSERT INTO once (name) VALUES (?) ON CONFLICT DO NOTHING", name)
		if res.Error != nil || res.RowsAffected == 0 {
			return res.Error
		}
		return do(tx)
	})
}
