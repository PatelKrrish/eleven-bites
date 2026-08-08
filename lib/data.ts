import { MenuItem } from "./types";

export const menu: MenuItem[] = [
  { 
    id: "c1", 
    name: "Classic Cappuccino", 
    description: "Double espresso, silky milk and a cloud of foam.", 
    price: 180, 
    category: "Coffee", 
    image: "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=800&q=80", 
    vegetarian: true, 
    available: true,
    ingredients: [
      { ingredientId: "i1", quantityRequired: 0.02 },
      { ingredientId: "i2", quantityRequired: 0.2 }
    ]
  },
  { 
    id: "c2", 
    name: "Iced Caramel Latte", 
    description: "Cold brew, caramel and milk over ice.", 
    price: 220, 
    category: "Coffee", 
    image: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=800&q=80", 
    vegetarian: true, 
    available: true,
    ingredients: [
      { ingredientId: "i1", quantityRequired: 0.02 },
      { ingredientId: "i2", quantityRequired: 0.25 }
    ]
  },
  { 
    id: "c3", 
    name: "Café Mocha", 
    description: "Espresso with dark chocolate and steamed milk.", 
    price: 210, 
    category: "Coffee", 
    image: "https://images.unsplash.com/photo-1570968915860-54d5c301fa9f?auto=format&fit=crop&w=800&q=80", 
    vegetarian: true, 
    available: true,
    ingredients: [
      { ingredientId: "i1", quantityRequired: 0.02 },
      { ingredientId: "i2", quantityRequired: 0.2 },
      { ingredientId: "i3", quantityRequired: 0.05 }
    ]
  },
  { 
    id: "b1", 
    name: "Truffle Mushroom Toast", 
    description: "Sourdough, creamy mushrooms, herbs and parmesan.", 
    price: 290, 
    category: "Breakfast", 
    image: "https://images.unsplash.com/photo-1606756790138-261d2b21cd75?auto=format&fit=crop&w=800&q=80", 
    vegetarian: true, 
    available: true,
    ingredients: [
      { ingredientId: "i5", quantityRequired: 1 },
      { ingredientId: "i6", quantityRequired: 0.1 }
    ]
  },
  { 
    id: "b2", 
    name: "Avocado Sunrise", 
    description: "Avocado, cherry tomatoes and feta on toasted sourdough.", 
    price: 320, 
    category: "Breakfast", 
    image: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=800&q=80", 
    vegetarian: true, 
    available: true,
    ingredients: [
      { ingredientId: "i5", quantityRequired: 1 },
      { ingredientId: "i7", quantityRequired: 1 }
    ]
  },
  { 
    id: "s1", 
    name: "Pesto Grilled Sandwich", 
    description: "Mozzarella, tomato, basil pesto and crisp focaccia.", 
    price: 260, 
    category: "Bites", 
    image: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=800&q=80", 
    vegetarian: true, 
    available: true,
    ingredients: [
      { ingredientId: "i9", quantityRequired: 0.1 }
    ]
  },
  { 
    id: "s2", 
    name: "Smoky Chicken Panini", 
    description: "Roast chicken, cheddar, peppers and chipotle mayo.", 
    price: 310, 
    category: "Bites", 
    image: "https://images.unsplash.com/photo-1539252554453-80ab65ce3586?auto=format&fit=crop&w=800&q=80", 
    available: true,
    ingredients: [
      { ingredientId: "i8", quantityRequired: 0.15 },
      { ingredientId: "i9", quantityRequired: 0.1 }
    ]
  },
  { 
    id: "d1", 
    name: "Burnt Basque Cheesecake", 
    description: "Caramelised top, soft centre and berry compote.", 
    price: 240, 
    category: "Dessert", 
    image: "https://images.unsplash.com/photo-1524351199678-941a58a3df50?auto=format&fit=crop&w=800&q=80", 
    vegetarian: true, 
    available: true,
    ingredients: [
      { ingredientId: "i2", quantityRequired: 0.1 }
    ]
  },
  { 
    id: "d2", 
    name: "Sea Salt Brownie", 
    description: "Fudgy chocolate brownie finished with flaky salt.", 
    price: 170, 
    category: "Dessert", 
    image: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=800&q=80", 
    vegetarian: true, 
    available: true,
    ingredients: [
      { ingredientId: "i3", quantityRequired: 0.05 }
    ]
  }
];

export const categories = ["All", "Coffee", "Breakfast", "Bites", "Dessert"];
export const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
