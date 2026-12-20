import type { Project, ProjectAsset } from "@/lib/schemas"
import cartImg from "./images/cart.svg"
import checkoutImg from "./images/checkout.svg"
import loginImg from "./images/login.svg"
import productsImg from "./images/products.svg"

export const mockProjects: Project[] = [
  {
    id: "p-shopflow",
    name: "ShopFlow",
    description:
      "B2C e-commerce web shop. Customers browse products, add them to a cart, apply discount codes and pay by card or BLIK. Admins manage the catalogue and orders in a separate panel.",
    platform: "web",
    glossary: [
      { term: "Cart", definition: "Per-customer basket, kept for 30 days for signed-in users." },
      { term: "Discount code", definition: "Case-insensitive code; one code per order." },
      { term: "BLIK", definition: "Polish mobile payment method using a 6-digit code." },
      { term: "SKU", definition: "Stock keeping unit; unique product variant id." },
    ],
    roles: [
      { name: "Guest", description: "Browses and adds to cart; must sign in to pay." },
      { name: "Customer", description: "Signed-in shopper with order history." },
      { name: "Admin", description: "Manages products, prices, discount codes and orders." },
    ],
    environments: [
      { name: "DEV", details: "https://dev.shopflow.test · Chrome 131 · seeded data" },
      { name: "STAGE", details: "https://stage.shopflow.test · payment sandbox" },
      { name: "PROD", details: "https://shopflow.test · read-only checks" },
    ],
    devices: [
      { name: "Desktop Chrome", details: "Chrome 131 · Windows 11 · 1920×1080" },
      { name: "Desktop Firefox", details: "Firefox 133 · macOS 15" },
      { name: "iPhone 15", details: "Safari · iOS 18 · 390×844" },
      { name: "Galaxy S20", details: "Chrome · Android 13 · 360×800" },
    ],
    isConfidential: false,
    updatedAt: "2026-12-18T09:12:00Z",
  },
  {
    id: "p-fieldops",
    name: "FieldOps",
    description:
      "Android app for field technicians: job list, offline mode, photo documentation and customer signature. Client project under NDA.",
    platform: "mobile",
    glossary: [{ term: "Job", definition: "A single service visit assigned to a technician." }],
    roles: [
      { name: "Technician", description: "Executes jobs on site." },
      { name: "Dispatcher", description: "Assigns jobs from the web back office." },
    ],
    environments: [
      { name: "QA", details: "Build 2.14.0-rc2 · back office https://qa.fieldops.test" },
    ],
    devices: [
      { name: "Pixel 8", details: "Android 15" },
      { name: "Zebra TC58", details: "Android 13 · rugged scanner" },
    ],
    isConfidential: true,
    updatedAt: "2026-12-10T15:40:00Z",
  },
]

export const mockAssets: ProjectAsset[] = [
  {
    id: "a-1",
    projectId: "p-shopflow",
    storagePath: "mock/p-shopflow/a-1.svg",
    url: loginImg,
    caption: "Sign-in page with error",
  },
  {
    id: "a-2",
    projectId: "p-shopflow",
    storagePath: "mock/p-shopflow/a-2.svg",
    url: productsImg,
    caption: "Product listing",
  },
  {
    id: "a-3",
    projectId: "p-shopflow",
    storagePath: "mock/p-shopflow/a-3.svg",
    url: cartImg,
    caption: "Cart with discount applied",
  },
  {
    id: "a-4",
    projectId: "p-shopflow",
    storagePath: "mock/p-shopflow/a-4.svg",
    url: checkoutImg,
    caption: "Checkout: shipping and payment",
  },
]
