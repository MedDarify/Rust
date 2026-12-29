// Package sample describes the sample company: made-up customers, drivers and
// trucks on real roads. Freight and fleet both start from this list, so they
// agree on every name from the first minute.
package sample

import (
	"fmt"
	"strings"
	"time"
)

type Site struct{ City, Name, Address string } // City is a place of the road network
type Good struct {
	Name             string
	Cold             bool
	Temp             float64
	Low, High, Kg    int // pallets, and kilograms on one of them
	From, To, Weight int // sites
	Night            bool
}
type Customer struct {
	ID, Name, Industry, City, Color string
	Contact, Job                    string
	Terms                           int
	Credit, Rate                    float64
	Opens, Closes                   string
	Sites                           []Site
	Goods                           []Good
	Trouble                         float64 // how often their loads used to be late
}

// good is a short way to write one kind of load that a customer sends often.
func good(name string, from, to, low, high, kg, weight int) Good {
	return Good{Name: name, From: from, To: to, Low: low, High: high, Kg: kg, Weight: weight}
}
func (g Good) cold(t float64) Good { g.Cold, g.Temp = true, t; return g }
func (g Good) night() Good         { g.Night = true; return g }

var Customers = []Customer{
	{ID: "souss-primeurs", Name: "Souss Primeurs", Industry: "Fruit and vegetables", City: "agadir", Color: "#2f8f4e", Contact: "Hind Amghar", Job: "Export manager", Terms: 30, Credit: 400000, Rate: 13.2, Opens: "05:00", Closes: "23:00",
		Sites: []Site{{"agadir", "Packing house", "Industrial zone, Aït Melloul"}, {"casa", "Cold store", "Rue des Halles, Sidi Othmane"}, {"tmed", "Export hall", "Logistics zone, Tanger Med"}},
		Goods: []Good{good("Tomatoes", 0, 1, 20, 26, 780, 4).cold(8).night(), good("Peppers and courgettes", 0, 1, 16, 24, 610, 3).cold(8).night(), good("Strawberries for export", 1, 2, 18, 26, 520, 6).cold(2).night(), good("Empty crates", 1, 0, 20, 26, 240, 3)}},
	{ID: "marina-market", Name: "Marina Market", Industry: "Supermarkets", City: "casa", Color: "#d9480f", Contact: "Youssef Lahlou", Job: "Head of supply", Terms: 45, Credit: 650000, Rate: 12.1, Opens: "05:00", Closes: "21:00",
		Sites: []Site{{"casa", "Main warehouse", "Boulevard Chefchaouni, Aïn Sebaâ"}, {"rabat", "Rabat hub", "Zone Ryad, Témara road"}, {"tanger", "Tangier hub", "Gzenaya industrial zone"}, {"marra", "Marrakech hub", "Sidi Ghanem"}, {"fes", "Fès hub", "Sidi Brahim"}, {"agadir", "Agadir hub", "Tassila"}},
		Goods: []Good{good("Groceries", 0, 2, 22, 26, 690, 9), good("Groceries", 0, 4, 20, 26, 690, 5), good("Groceries", 0, 3, 20, 26, 690, 5), good("Dry goods", 0, 2, 22, 26, 640, 6).night(), good("Dry goods", 0, 3, 22, 26, 640, 5).night(), good("Dry goods", 0, 4, 22, 26, 640, 5).night(), good("Chilled food", 0, 1, 14, 22, 560, 5).cold(4).night(), good("Chilled food", 0, 2, 16, 24, 560, 7).cold(4).night(), good("Groceries", 0, 5, 20, 26, 690, 3), good("Returned pallets", 2, 0, 22, 26, 210, 5).night(), good("Returned pallets", 4, 0, 22, 26, 210, 4).night(), good("Returned pallets", 3, 0, 22, 26, 210, 4).night()}},
	{ID: "rif-dairy", Name: "Rif Dairy", Industry: "Dairy", City: "lara", Color: "#1c7ed6", Contact: "Karim Benhaddou", Job: "Dispatch manager", Terms: 30, Credit: 300000, Rate: 13.8, Opens: "04:00", Closes: "20:00", Trouble: 0.05,
		Sites: []Site{{"lara", "Dairy", "Route de Rabat"}, {"casa", "Depot", "Lissasfa"}, {"fes", "Depot", "Bensouda"}},
		Goods: []Good{good("Milk and yoghurt", 0, 1, 20, 26, 820, 7).cold(4).night(), good("Milk and yoghurt", 0, 2, 14, 22, 820, 3).cold(4), good("Packaging", 1, 0, 18, 26, 310, 4)}},
	{ID: "atlantic-catch", Name: "Atlantic Catch", Industry: "Fish", City: "agadir", Color: "#0b7285", Contact: "Nadia Ouhammou", Job: "Sales manager", Terms: 21, Credit: 250000, Rate: 14.6, Opens: "03:00", Closes: "19:00", Trouble: 0.06,
		Sites: []Site{{"agadir", "Harbour hall", "Port of Agadir"}, {"casa", "Fish market", "Port of Casablanca"}, {"tmed", "Export hall", "Tanger Med"}},
		Goods: []Good{good("Frozen sardines", 0, 1, 18, 26, 860, 4).cold(-18).night(), good("Fresh fish on ice", 1, 2, 12, 20, 640, 5).cold(1).night()}},
	{ID: "nour-textile", Name: "Nour Textile", Industry: "Textile", City: "tanger", Color: "#c2255c", Contact: "Samira El Fassi", Job: "Logistics manager", Terms: 60, Credit: 350000, Rate: 11.4, Opens: "07:00", Closes: "18:00",
		Sites: []Site{{"tanger", "Factory", "Moghogha industrial zone"}, {"casa", "Warehouse", "Derb Omar"}},
		Goods: []Good{good("Clothing", 0, 1, 14, 26, 260, 7), good("Fabric rolls", 1, 0, 12, 22, 540, 5)}},
	{ID: "cap-nord-parts", Name: "Cap Nord Parts", Industry: "Car parts", City: "tmed", Color: "#495057", Contact: "Omar Tazi", Job: "Plant logistics", Terms: 45, Credit: 800000, Rate: 12.8, Opens: "00:00", Closes: "23:59",
		Sites: []Site{{"tmed", "Consolidation centre", "Tanger Med"}, {"kenitra", "Assembly plant", "Atlantic Free Zone"}, {"casa", "Spare parts centre", "Bouskoura"}},
		Goods: []Good{good("Wiring harnesses", 0, 1, 14, 24, 330, 7).night(), good("Seat frames", 1, 0, 18, 26, 410, 6).night(), good("Spare parts", 0, 2, 12, 22, 380, 7).night(), good("Spare parts", 2, 0, 10, 20, 380, 6).night()}},
	{ID: "gharb-grain", Name: "Gharb Grain", Industry: "Flour and feed", City: "kenitra", Color: "#b08900", Contact: "Abdellah Rmili", Job: "Mill manager", Terms: 30, Credit: 280000, Rate: 10.9, Opens: "06:00", Closes: "19:00",
		Sites: []Site{{"kenitra", "Mill", "Bir Rami"}, {"meknes", "Depot", "Mejjat"}, {"tanger", "Depot", "Gzenaya"}, {"casa", "Bakery supply", "Aïn Chock"}},
		Goods: []Good{good("Flour", 0, 1, 20, 24, 960, 5), good("Flour", 0, 2, 20, 24, 960, 6), good("Flour", 0, 3, 20, 24, 960, 4)}},
	{ID: "ziz-olives", Name: "Ziz Olives", Industry: "Olive oil", City: "meknes", Color: "#5c940d", Contact: "Leïla Berrada", Job: "Owner", Terms: 30, Credit: 180000, Rate: 12.4, Opens: "07:00", Closes: "19:00",
		Sites: []Site{{"meknes", "Oil mill", "Route de Moulay Idriss"}, {"casa", "Bottling plant", "Tit Mellil"}, {"tmed", "Export hall", "Tanger Med"}},
		Goods: []Good{good("Olive oil", 0, 1, 14, 22, 890, 5), good("Olive oil for export", 0, 2, 14, 22, 890, 3), good("Glass bottles", 1, 0, 16, 26, 420, 4)}},
	{ID: "sais-paper", Name: "Saïs Paper", Industry: "Paper", City: "fes", Color: "#7048e8", Contact: "Mehdi Alaoui", Job: "Sales manager", Terms: 60, Credit: 260000, Rate: 11.2, Opens: "07:00", Closes: "18:00", Trouble: 0.04,
		Sites: []Site{{"fes", "Paper mill", "Aïn Kadous"}, {"rabat", "Office supply", "Takaddoum"}, {"casa", "Printing house", "Oukacha"}},
		Goods: []Good{good("Cardboard", 0, 2, 22, 26, 640, 6), good("Office paper", 0, 1, 18, 24, 880, 4), good("Waste paper", 2, 0, 20, 26, 520, 5)}},
	{ID: "ocre-ceramics", Name: "Ocre Ceramics", Industry: "Tiles and pottery", City: "safi", Color: "#a61e4d", Contact: "Fatiha Ghazi", Job: "Dispatch", Terms: 45, Credit: 150000, Rate: 11.9, Opens: "07:00", Closes: "17:30",
		Sites: []Site{{"safi", "Kiln hall", "Colline des potiers"}, {"casa", "Showroom warehouse", "Lissasfa"}, {"marra", "Building yard", "Sidi Ghanem"}},
		Goods: []Good{good("Floor tiles", 0, 1, 14, 20, 1080, 5), good("Pottery", 0, 2, 12, 20, 480, 3), good("Clay and glaze", 1, 0, 14, 20, 940, 3)}},
	{ID: "doukkala-sugar", Name: "Doukkala Sugar", Industry: "Sugar", City: "jadida", Color: "#e67700", Contact: "Rachid Sebti", Job: "Shipping office", Terms: 30, Credit: 320000, Rate: 10.6, Opens: "05:00", Closes: "20:00",
		Sites: []Site{{"jadida", "Refinery", "Sidi Bennour road"}, {"casa", "Depot", "Aïn Sebaâ"}, {"rabat", "Depot", "Salé"}},
		Goods: []Good{good("Sugar", 0, 1, 20, 24, 970, 5), good("Sugar", 0, 2, 20, 24, 970, 4), good("Packaging film", 1, 0, 14, 22, 360, 3)}},
	{ID: "plateau-minerals", Name: "Plateau Minerals", Industry: "Minerals", City: "khour", Color: "#868e96", Contact: "Hassan Naciri", Job: "Yard manager", Terms: 45, Credit: 380000, Rate: 11.1, Opens: "05:00", Closes: "21:00",
		Sites: []Site{{"khour", "Quarry yard", "Boujniba"}, {"jadida", "Port store", "Jorf Lasfar"}, {"casa", "Lab and depot", "Aïn Sebaâ"}},
		Goods: []Good{good("Bagged minerals", 0, 1, 18, 22, 1090, 4), good("Bagged minerals", 0, 2, 18, 22, 1090, 3), good("Machine parts", 2, 0, 8, 16, 620, 3)}},
	{ID: "menara-build", Name: "Menara Build", Industry: "Building supplies", City: "marra", Color: "#e8590c", Contact: "Soukaina Radi", Job: "Purchasing", Terms: 60, Credit: 420000, Rate: 11.6, Opens: "06:30", Closes: "18:30",
		Sites: []Site{{"marra", "Yard", "Route de Safi"}, {"casa", "Import warehouse", "Port of Casablanca"}, {"agadir", "Yard", "Tikiouine"}},
		Goods: []Good{good("Paint and fittings", 1, 0, 16, 24, 720, 6), good("Insulation", 0, 2, 20, 26, 190, 3), good("Stone panels", 0, 1, 12, 18, 1180, 4)}},
	{ID: "zenata-pharma", Name: "Zenata Pharma", Industry: "Medicine", City: "moham", Color: "#087f5b", Contact: "Dr. Imane Chraibi", Job: "Quality manager", Terms: 30, Credit: 500000, Rate: 16.8, Opens: "06:00", Closes: "20:00",
		Sites: []Site{{"moham", "Distribution centre", "Zenata"}, {"rabat", "Hospital store", "Souissi"}, {"fes", "Wholesaler", "Route de Sefrou"}, {"marra", "Wholesaler", "Guéliz"}, {"oujda", "Wholesaler", "Route de Jerada"}},
		Goods: []Good{good("Medicine", 0, 2, 8, 16, 290, 5).cold(5), good("Vaccines", 0, 1, 4, 10, 180, 3).cold(4), good("Medicine", 0, 3, 8, 16, 290, 4).cold(5), good("Medicine", 0, 4, 8, 16, 290, 2).cold(5)}},
	{ID: "oriental-citrus", Name: "Oriental Citrus", Industry: "Fruit", City: "oujda", Color: "#f08c00", Contact: "Mourad Belkacem", Job: "Packing house", Terms: 21, Credit: 200000, Rate: 12.9, Opens: "05:00", Closes: "22:00",
		Sites: []Site{{"oujda", "Packing house", "Route de Berkane"}, {"casa", "Wholesale market", "Sidi Othmane"}, {"fes", "Wholesale market", "Bensouda"}},
		Goods: []Good{good("Clementines", 0, 1, 20, 26, 760, 4).cold(6).night(), good("Clementines", 0, 2, 18, 24, 760, 3).cold(6)}},
	{ID: "casbah-drinks", Name: "Casbah Drinks", Industry: "Drinks", City: "berre", Color: "#1098ad", Contact: "Anas Filali", Job: "Transport planner", Terms: 30, Credit: 450000, Rate: 11.3, Opens: "05:00", Closes: "21:00",
		Sites: []Site{{"berre", "Bottling plant", "Industrial zone"}, {"tanger", "Depot", "Mesnana"}, {"marra", "Depot", "Sidi Ghanem"}, {"fes", "Depot", "Sidi Brahim"}, {"rabat", "Depot", "Aïn Atiq"}},
		Goods: []Good{good("Water and juice", 0, 1, 20, 24, 980, 6).night(), good("Water and juice", 0, 2, 20, 24, 980, 5), good("Water and juice", 0, 3, 20, 24, 980, 4), good("Water and juice", 0, 4, 20, 24, 980, 3), good("Empty bottles", 3, 0, 22, 26, 260, 3), good("Empty bottles", 2, 0, 22, 26, 260, 3).night(), good("Empty bottles", 1, 0, 22, 26, 260, 4).night()}},
	{ID: "volt-and-co", Name: "Volt & Co", Industry: "Household machines", City: "casa", Color: "#364fc7", Contact: "Driss Bennani", Job: "Import manager", Terms: 45, Credit: 550000, Rate: 12.6, Opens: "07:00", Closes: "19:00",
		Sites: []Site{{"casa", "Import warehouse", "Sidi Maârouf"}, {"tanger", "Shop store", "Val Fleuri"}, {"agadir", "Shop store", "Talborjt"}, {"oujda", "Shop store", "Centre"}},
		Goods: []Good{good("Washing machines", 0, 1, 18, 26, 330, 5), good("Fridges", 0, 2, 16, 24, 300, 4), good("Televisions", 0, 3, 14, 22, 210, 2)}},
	{ID: "tadla-poultry", Name: "Tadla Poultry", Industry: "Meat", City: "beni", Color: "#c92a2a", Contact: "Brahim Ziani", Job: "Plant manager", Terms: 21, Credit: 220000, Rate: 13.5, Opens: "03:00", Closes: "18:00",
		Sites: []Site{{"beni", "Plant", "Route de Fkih Ben Salah"}, {"casa", "Wholesale market", "Aïn Chock"}, {"rabat", "Wholesale market", "Akkari"}},
		Goods: []Good{good("Chicken", 0, 1, 16, 24, 640, 5).cold(2).night(), good("Chicken", 0, 2, 14, 22, 640, 3).cold(2).night(), good("Feed", 1, 0, 18, 24, 940, 4)}},
	{ID: "argan-house", Name: "Argan House", Industry: "Cosmetics", City: "essa", Color: "#9c6644", Contact: "Zineb Outaleb", Job: "Co-op manager", Terms: 30, Credit: 120000, Rate: 13.1, Opens: "08:00", Closes: "17:00",
		Sites: []Site{{"essa", "Co-operative", "Ghazoua"}, {"casa", "Export office", "Aïn Sebaâ"}, {"agadir", "Shop store", "Centre"}},
		Goods: []Good{good("Argan oil", 0, 1, 6, 14, 520, 4), good("Bottles and boxes", 1, 0, 8, 16, 300, 2)}},
	{ID: "bouregreg-books", Name: "Bouregreg Books", Industry: "Books", City: "rabat", Color: "#5f3dc4", Contact: "Ghita Mansouri", Job: "Distribution", Terms: 60, Credit: 110000, Rate: 11.0, Opens: "08:00", Closes: "18:00",
		Sites: []Site{{"rabat", "Publisher", "Agdal"}, {"casa", "Book store", "Maârif"}, {"tanger", "Book store", "Centre"}, {"fes", "Book store", "Ville nouvelle"}},
		Goods: []Good{good("School books", 0, 1, 10, 20, 740, 4), good("School books", 0, 2, 10, 20, 740, 4), good("School books", 0, 3, 8, 18, 740, 3)}},
	{ID: "medina-furniture", Name: "Medina Furniture", Industry: "Furniture", City: "fes", Color: "#846358", Contact: "Jaafar Squalli", Job: "Workshop manager", Terms: 45, Credit: 160000, Rate: 11.8, Opens: "08:00", Closes: "18:00",
		Sites: []Site{{"fes", "Workshops", "Aïn Nokbi"}, {"casa", "Showroom", "Route d'El Jadida"}, {"tanger", "Showroom", "Malabata"}},
		Goods: []Good{good("Furniture", 0, 1, 14, 24, 230, 4), good("Furniture", 0, 2, 12, 22, 230, 3), good("Wood panels", 1, 0, 14, 20, 860, 3)}},
	{ID: "polar-foods", Name: "Polar Foods", Industry: "Frozen food", City: "moham", Color: "#3b5bdb", Contact: "Kenza Lamrani", Job: "Operations", Terms: 30, Credit: 480000, Rate: 14.2, Opens: "04:00", Closes: "22:00",
		Sites: []Site{{"moham", "Cold store", "Industrial zone"}, {"tanger", "Cold store", "Gzenaya"}, {"agadir", "Cold store", "Aït Melloul"}, {"meknes", "Cold store", "Sidi Bouzekri"}},
		Goods: []Good{good("Frozen vegetables", 0, 1, 18, 26, 700, 6).cold(-20).night(), good("Frozen food", 0, 2, 18, 26, 700, 3).cold(-20).night(), good("Ice cream", 0, 3, 14, 22, 430, 4).cold(-22)}},
	{ID: "skhirat-flowers", Name: "Skhirat Flowers", Industry: "Flowers", City: "skhi", Color: "#d6336c", Contact: "Meryem Kabbaj", Job: "Grower", Terms: 14, Credit: 90000, Rate: 14.9, Opens: "04:00", Closes: "16:00",
		Sites: []Site{{"skhi", "Greenhouses", "Route de Bouznika"}, {"tmed", "Export hall", "Tanger Med"}, {"casa", "Flower market", "Derb Ghallef"}},
		Goods: []Good{good("Cut roses", 0, 1, 10, 20, 190, 5).cold(3).night(), good("Cut roses", 0, 2, 8, 16, 190, 3).cold(3)}},
	{ID: "tingis-care", Name: "Tingis Care", Industry: "Cosmetics", City: "tanger", Color: "#ae3ec9", Contact: "Adil Cherkaoui", Job: "Supply chain", Terms: 45, Credit: 240000, Rate: 12.2, Opens: "07:00", Closes: "18:00",
		Sites: []Site{{"tanger", "Factory", "Gzenaya free zone"}, {"casa", "Warehouse", "Bouskoura"}, {"rabat", "Warehouse", "Aïn Aouda"}},
		Goods: []Good{good("Soap and shampoo", 0, 1, 18, 26, 610, 6), good("Soap and shampoo", 0, 2, 14, 24, 610, 4), good("Raw materials", 1, 0, 14, 22, 780, 4)}},
}

type Driver struct {
	ID, Name, Phone, Home string
	Cold, Hazard          bool
	Off                   bool
	Shift                 int // 0 early, 1 day, 2 afternoon, 3 night
	Vehicle               string
}
type Vehicle struct {
	ID, Make, Model, Plate, VIN, Color, Trailer, Home string
	Year                                              int
	Cold                                              bool
}

var first = strings.Fields("Yassine Salma Hamza Imad Khadija Tarik Zakaria Mounir Asmae Said Bilal Nabil Houda Othman Redouane Ilham Ayoub Jamal Mustapha Sanae Walid Hicham Rim Fouad Larbi Amine Btissam Noureddine Adnane Hakim Siham Marouane Reda Lahcen Naima Ismail")
var last = strings.Fields("Idrissi Bouzid Amrani Khattabi Saidi Benjelloun Mansour Ouazzani Zerouali Haddad Lamzouri Chaoui Bakkali Tahiri Jabri Moutawakil Rahmouni Kettani Belhaj Sefrioui Azzouzi Hamdaoui Lakhdar Naji Bennis Mrabet Skalli Ziani Harrak Yacoubi Fassi")
var homes = []string{"casa", "casa", "tanger", "casa", "agadir", "marra", "fes", "casa", "tanger", "kenitra", "meknes", "casa", "rabat", "tmed", "safi", "beni", "oujda", "casa", "agadir", "lara", "moham", "fes", "marra", "casa"}

const (
	DriverCount  = 84
	VehicleCount = 88
)

func VehicleID(i int) string { return fmt.Sprintf("T-%03d", 201+i) }
func DriverID(i int) string  { return fmt.Sprintf("D-%03d", 101+i) }

// Drivers and their trucks: driver i drives truck i. The last four trucks have no driver.
func Drivers() []Driver {
	out := make([]Driver, DriverCount)
	for i := range out {
		out[i] = Driver{ID: DriverID(i), Name: first[i*7%len(first)] + " " + last[(i*11+i/len(last))%len(last)], Phone: fmt.Sprintf("+212 6 00 %02d %02d %02d", 10+i%80, (i*37)%100, (i*53)%100),
			Home: homes[i%len(homes)], Cold: i%5 < 3, Hazard: i%9 == 0, Shift: []int{0, 3, 1, 2, 0, 1, 3, 0, 2, 1}[i%10], Off: i == 17 || i == 41 || i == 70, Vehicle: VehicleID(i)}
	}
	return out
}

var models = []struct{ make, model, wmi, color string }{
	{"Volvo", "FH 460", "YV2RT40A", "#e8e2d4"}, {"Renault Trucks", "T 480", "VF630A16", "#f2f2ef"}, {"MAN", "TGX 18.470", "WMA06XZZ", "#d8d3c7"},
	{"Scania", "R 450", "YS2R4X20", "#e8e2d4"}, {"Mercedes-Benz", "Actros 1845", "W1T96302", "#f2f2ef"}, {"DAF", "XF 480", "XLRTEH43", "#cfd4d8"},
}

func Vehicles() []Vehicle {
	drivers, out := Drivers(), make([]Vehicle, VehicleCount)
	for i := range out {
		m, year := models[(i*5+i/7)%len(models)], 2018+(i*3)%8
		home, cold := homes[i%len(homes)], i%5 < 3
		if i < len(drivers) {
			home, cold = drivers[i].Home, drivers[i].Cold
		}
		trailer := fmt.Sprintf("Curtain trailer C-%d", 40+i)
		if cold {
			trailer = fmt.Sprintf("Fridge trailer F-%d", 40+i)
		}
		out[i] = Vehicle{ID: VehicleID(i), Make: m.make, Model: m.model, Year: year, Color: m.color, Cold: cold, Trailer: trailer, Home: home,
			Plate: fmt.Sprintf("%05d-%c-%d", 18210+i*317, "ABDEHW"[i%6], 1+(i*7)%40), VIN: fmt.Sprintf("%s%c%c%c%06d", m.wmi, "0123456789X"[i%11], "JKLMNPRSTV"[year-2018], 'B', 418200+i*731)}
	}
	return out
}

// Day is the first moment of a day on the clock of the company.
func Day(t time.Time, zone *time.Location) time.Time {
	y, m, d := t.In(zone).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, zone)
}
