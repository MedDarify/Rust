// start runs a program and prints how many milliseconds pass until it answers on /health.
package main

import (
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"time"
)

func main() {
	client := &http.Client{Timeout: time.Second, Transport: &http.Transport{DisableKeepAlives: true}}
	cmd := exec.Command(os.Args[1], os.Args[2:]...)
	cmd.Stderr = os.Stderr
	from := time.Now()
	if err := cmd.Start(); err != nil {
		panic(err)
	}
	for time.Since(from) < time.Minute {
		if r, err := client.Get("http://127.0.0.1:8080/health"); err == nil {
			r.Body.Close()
			if r.StatusCode == 200 {
				fmt.Println(float64(time.Since(from).Microseconds()) / 1000)
				cmd.Process.Kill()
				return
			}
		}
		time.Sleep(time.Millisecond)
	}
	os.Exit(1)
}
