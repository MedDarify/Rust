// Command types prints the TypeScript types of the API.
package main

import (
	"fmt"
	"os"

	"waybill/internal/gateway"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Print(gateway.Types())
		return
	}
	if err := os.WriteFile(os.Args[1], []byte(gateway.Types()), 0o644); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
