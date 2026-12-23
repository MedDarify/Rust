package Java;

import java.util.Arrays;
import java.util.Scanner;


class Java {

    public static void main(String[] args) {
        boolean flag = true;
        byte range = 124;
        short temperature = -200;
        int range2 = -4250000;
        long rangeL = -42332200000L;
        double number = -42.3;
        float numberf = -42.3f;
        System.out.println("Ready");
        int a = 12, b = 5;
        System.out.println("a + b = " + (a + b));
        System.out.println("a - b = " + (a - b));
        System.out.println("a * b = " + (a * b));
        System.out.println("a / b = " + (a / b));
        System.out.println("a % b = " + (a % b));

        Scanner input = new Scanner(System.in);

        System.out.print("Enter an integer: ");
        int numberinput = input.nextInt();
        System.out.println("You entered " + numberinput);
        System.out.print("Enter float: ");
        float myFloat = input.nextFloat();
        System.out.println("Float entered = " + myFloat);

        // Getting double input
        System.out.print("Enter double: ");
        double myDouble = input.nextDouble();

        System.out.println("Double entered = " + myDouble);

        // Getting String input
        System.out.print("Enter text: ");
        String myString = input.next();
        System.out.println("Text entered = " + myString);
        
        input.close();

        if (number > 0) {
            System.out.println("The number is positive.");
        } // execute this block
        // if number is not greater than 0
        else {
            System.out.println("The number is not positive.");
        }

        System.out.println("Statement outside if...else block");

        int [] variables = { 1, 2, 3, 4, 5 };
        System.out.println("First element: " + variables[0]);
        System.out.println("Second element: " + variables[1]);
        System.out.println("Third element: " + variables[2]);
        System.out.println("Fourth element: " + variables[3]);
        System.out.println("Fifth element: " + variables[4]);

        System.out.println("Length of array: " + variables.length);

        int [] positiveNumbers = variables;
        int sum = 0;
        for (int numbers : positiveNumbers) {
            System.out.println(numbers);
            sum += numbers;
        }
        System.out.println("Sum of elements: " + sum);

        int[] source = {2, 3, 12, 4, 12, -2};
      
        // copying entire source array to destination
        int[] destination1 = Arrays.copyOfRange(source, 0, source.length);      
        System.out.println("destination1 = " + Arrays.toString(destination1)); 
      
        // copying from index 2 to 5 (5 is not included) 
        int[] destination2 = Arrays.copyOfRange(source, 2, 5); 
        System.out.println("destination2 = " + Arrays.toString(destination2));
        int[][] sourced = {
              {1, 2, 3, 4}, 
              {5, 6},
              {0, 2, 42, -4, 5}
              };

        int[][] destination = new int[sourced.length][];

        for (int i = 0; i < destination.length; ++i) {

            // allocating space for each row of destination array
            destination[i] = new int[sourced[i].length];

            for (int j = 0; j < destination[i].length; ++j) {
                destination[i][j] = sourced[i][j];
            }
        }
     
        // displaying destination array
        System.out.println(Arrays.deepToString(destination));  
                
    }
}
