package main

import (
	"fmt"
	"maps"
	"slices"
	"time"
)

type Rectangle func(int, int) int
type Para struct {
	length  int
	breadth int
	color   string
	rect    Rectangle
}

func addNumbers(n1 int, n2 int) {
	sum := n1 + n2
	fmt.Println("Sum:", sum)
}

func run() func() {
	return func() {
		fmt.Println("return function ")
	}
}

func handlePanic() {
	if a := recover(); a != nil {
		fmt.Println("RECOVER", a)
	}
}

func division(num1, num2 int) {
	defer handlePanic()
	if num2 == 0 {
		panic("Cannot divide a number by zero")
	}
	result := num1 / num2
	fmt.Println("Result: ", result)
}

func worker(id int, jobs <-chan int, results chan<- string) {
	for job := range jobs {
		time.Sleep(50 * time.Millisecond)
		results <- fmt.Sprintf("worker %d finished job %d", id, job)
	}
}

func demoConcurrency() {
	jobs := make(chan int, 3)
	results := make(chan string, 3)
	timeout := time.After(250 * time.Millisecond)

	defer close(results)

	for w := 1; w <= 2; w++ {
		go worker(w, jobs, results)
	}

	for j := 1; j <= 3; j++ {
		jobs <- j
	}
	close(jobs)

	for i := 0; i < 3; i++ {
		select {
		case res := <-results:
			fmt.Println("select received:", res)
		case <-timeout:
			fmt.Println("select timed out waiting for results")
			return
		}
	}
}

func main() {
	var number int = 10
	// number := 200  // note: := only works for NEW variables, not redeclaring `number`
	var name string = "Morocco"
	var age int = 1337
	var id uint = 1
	const lightSpeed = 299792458
	var salary float64 = 16240.5
	// var (
	// 	name string = "Morocco"
	// 	age  int    = 1337
	// )
	fmt.Println("number value ==> : ", number, " id : ", id)
	fmt.Println("Country : ", name, " age: ", age)
	fmt.Println("Mounthly salary : ", salary)
	var message string = "Welcome to Programiz"
	fmt.Println(message)
	var value bool = false
	if value == false {
		fmt.Println("operation not correct ooops")
	}

	var readline string
	fmt.Print("Enter your readline : ")
	fmt.Scan(&readline)

	fmt.Printf("readline: %s \n", readline)

	num1 := 6
	num2 := 2

	sum := num1 + num2
	fmt.Printf("%d + %d = %d\n", num1, num2, sum)

	difference := num1 - num2
	fmt.Printf("%d - %d = %d\n", num1, num2, difference)

	product := num1 * num2
	fmt.Printf("%d * %d is %d\n", num1, num2, product)
	// explicit type casting

	var floatnumber float32 = 3.32
	var intvalue int32 = int32(floatnumber)
	fmt.Println(intvalue)

	number1 := 12
	number2 := 20

	if number1 == number2 {
		fmt.Printf("Result: %d == %d \n", number1, number2)
	} else if number1 > number2 {
		fmt.Printf("Result: %d > %d ", number1, number2)
	} else {
		fmt.Printf("Result: %d < %d", number1, number2)
	}
	dayOfWeek := "Sunday"

	switch dayOfWeek {
	case "Saturday", "Sunday":
		fmt.Println("Weekend")

	case "Monday", "Tuesday", "Wednesday", "Thursday", "Friday":
		fmt.Println("Weekday")

	default:
		fmt.Println("Invalid day")
	}
	for i := 1; i <= 5; i++ {
		fmt.Println(i)
	}
	numbers := [5]int{11, 22, 33, 44, 55}
	for item := range numbers {
		fmt.Println(numbers[item])
	}
	sliceNumbers := numbers[2:5]
	fmt.Println(sliceNumbers)
	multiplier := 1
	for multiplier <= 10 {
		product := 5 * multiplier
		fmt.Printf("5 * %d = %d\n", multiplier, product)
		multiplier++
	}

	numb := [5]int{21, 24, 27, 30, 33}

	length := len(numb)
	fmt.Println("length of this array ==> ", length)
	for index, item := range numb {
		fmt.Printf("numb[%d] = %d \n", index, item)
	}
	extended := append(numb[:], 36, 39)
	fmt.Println("appended:", extended)
	copied := make([]int, len(numb))
	nCopied := copy(copied, numb[:])
	fmt.Printf("copied (%d elems): %v\n", nCopied, copied)
	fmt.Println("equal to copy:", slices.Equal(numb[:], copied))
	fmt.Println("equal to extended:", slices.Equal(numb[:], extended))

	subjectMarks := map[string]float32{
		"Java":   80,
		"Python": 81,
		"Golang": 85,
	}

	fmt.Println("Marks obtained (len:", len(subjectMarks), "):")
	for subject, marks := range subjectMarks {
		fmt.Println(subject, ":", marks)
	}
	if rustMarks, ok := subjectMarks["Rust"]; !ok {
		fmt.Println("Rust not found yet")
	} else {
		fmt.Println("Rust:", rustMarks)
	}
	subjectMarks["Rust"] = 90
	subjectMarks["Java"] = 82
	backup := maps.Clone(subjectMarks)
	fmt.Println("Equal to backup:", maps.Equal(subjectMarks, backup))

	delete(subjectMarks, "Python")
	fmt.Println("After delete Python:", subjectMarks)

	extra := map[string]float32{"Python": 84, "Go": 88}
	maps.Copy(subjectMarks, extra)
	fmt.Println("After maps.Copy:", subjectMarks)
	clear(subjectMarks)
	fmt.Println("After clear (len):", len(subjectMarks))

	arrayInteger := [2][2]int{{1, 2}, {3, 4}}
	for i := 0; i < 2; i++ {
		for j := 0; j < 2; j++ {
			fmt.Println(arrayInteger[i][j])
		}
	}
	result := Para{
		length:  12,
		breadth: 12,
		color:   "Green",
		rect: func(length int, breadth int) int {
			return length * breadth
		},
	}
	fmt.Println(result)
	addNumbers(result.length, result.breadth)
	g1 := run()
	g1()
	fmt.Println("Final sum:", sum)
	division(4, 2)
	division(8, 0)
	division(2, 8)

	demoConcurrency()
}
