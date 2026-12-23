package Java;

class Bicycle {
    int id;
    String name;
    String model;
    String color;
    int price;
    int speed;
    int damage;

    void printSummary() {
        System.out.println(id + " - " + name + " (" + model + ", " + color + "): $" + price);
    }

    void startBicycle(int speed) {
        System.out.println("Bicycle is starting...");
        while (speed > 0) {
            System.out.println("Current speed: " + speed + " km/h");
            timeDelay(1000); // Simulate time delay of 1 second
            speed -= 5; // Decrease speed by 5 km/h
        }
    }

    void timeDelay(int milliseconds) {
        try {
            Thread.sleep(milliseconds);
        } catch (InterruptedException e) {
            e.printStackTrace();
        }
    }

    void applyDamage(int damage) {
        this.damage += damage;
        System.out.println("Bicycle has taken " + damage + " damage. Total damage: " + this.damage);
    }
}



public class BicycleDemo {
    public static void main(String[] args) {
        Bicycle bicycle1 = new Bicycle();
        bicycle1.id = 1;
        bicycle1.name = "Roadster";
        bicycle1.model = "2026";
        bicycle1.color = "Blue";
        bicycle1.price = 750;
        bicycle1.speed = 25;
        bicycle1.damage = 0;

        bicycle1.printSummary();
        bicycle1.startBicycle(bicycle1.speed);
        bicycle1.applyDamage(10);
        bicycle1.printSummary();
        System.out.println("Hello, World!");
    }
}