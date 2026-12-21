package Java;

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
    }
}
