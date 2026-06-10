import { connectDatabase } from "./mongoose.js";
import type { HydratedDocument } from "mongoose";
import { env } from "../config/env.js";
import { hashValue } from "../utils/security.js";
import { slug } from "../utils/ids.js";
import { User } from "../modules/users/user.model.js";
import { Merchant, MerchantUser } from "../modules/merchants/merchant.model.js";
import { MerchantCategory } from "../modules/merchant-categories/merchant-category.model.js";
import { ProductType } from "../modules/product-types/product-type.model.js";
import { Category } from "../modules/categories/category.model.js";
import { Product } from "../modules/products/product.model.js";
import { Branch } from "../modules/branches/branch.model.js";
import { Inventory } from "../modules/inventory/inventory.model.js";
import { Unit } from "../modules/units/unit.model.js";
import { Currency } from "../modules/currencies/currency.model.js";

type MerchantCategoryDocument = HydratedDocument<{
  name: string;
  slug: string;
  defaultRequiresBranches: boolean;
  defaultFulfillmentMethods: string[];
  isActive: boolean;
}>;

await connectDatabase();

const upsertUser = async (email: string, name: string, role: "system_admin" | "admin" | "customer" | "merchant", password: string) =>
  User.findOneAndUpdate({ email }, { $setOnInsert: { email, name, role, passwordHash: await hashValue(password), isActive: true } }, { upsert: true, new: true });

const systemAdmin = await upsertUser(env.SEED_SYSTEM_ADMIN_EMAIL, "Loqta Owner", "system_admin", env.SEED_SYSTEM_ADMIN_PASSWORD);
await upsertUser(env.SEED_ADMIN_EMAIL, "Loqta Admin", "admin", env.SEED_ADMIN_PASSWORD);
const customer = await upsertUser(env.SEED_CUSTOMER_EMAIL, "Sample Customer", "customer", env.SEED_CUSTOMER_PASSWORD);
const fashionOwner = await upsertUser("fashion.merchant@loqta.local", "Fashion Merchant", "merchant", "ChangeMe123!");
const cafeOwner = await upsertUser("cafe.merchant@loqta.local", "Cafe Merchant", "merchant", "ChangeMe123!");

const units = [
  ["Gram", "g"],
  ["Kilogram", "kg"],
  ["Milliliter", "ml"],
  ["Liter", "l"],
  ["Piece", "piece"],
  ["Pack", "pack"],
  ["Serving", "serving"]
] as const;

for (const [name, code] of units) {
  await Unit.findOneAndUpdate({ code }, { name, code, isActive: true }, { upsert: true });
}

const currencies = [
  ["IQD", "Iraqi Dinar", "IQD", 1, true],
  ["USD", "US Dollar", "$", 1310, false]
] as const;

for (const [code, name, symbol, rateToDefault, isDefault] of currencies) {
  await Currency.findOneAndUpdate({ code }, { code, name, symbol, rateToDefault, isDefault, isActive: true }, { upsert: true });
}

const merchantCategories = [
  ["Fashion", false, ["delivery"]],
  ["Cosmetics", false, ["delivery"]],
  ["Electronics", false, ["delivery"]],
  ["Restaurant", true, ["pickup", "delivery"]],
  ["Cafe", true, ["pickup", "delivery"]]
] as const;

const merchantCategoryBySlug = new Map<string, MerchantCategoryDocument>();
for (const [name, defaultRequiresBranches, defaultFulfillmentMethods] of merchantCategories) {
  const categorySlug = slug(name);
  const category = await MerchantCategory.findOneAndUpdate(
    { slug: categorySlug },
    { name, slug: categorySlug, defaultRequiresBranches, defaultFulfillmentMethods, isActive: true },
    { upsert: true, new: true }
  );
  merchantCategoryBySlug.set(categorySlug, category);
}

const fashionCategory = merchantCategoryBySlug.get("fashion")!;
const cosmeticsCategory = merchantCategoryBySlug.get("cosmetics")!;
const restaurantCategory = merchantCategoryBySlug.get("restaurant")!;
const cafeCategory = merchantCategoryBySlug.get("cafe")!;

const clothes = await ProductType.findOneAndUpdate(
  { slug: "clothes" },
  { name: "Clothes", slug: "clothes", merchantCategoryIds: [fashionCategory!._id], isActive: true, fields: [
    { key: "size", label: "Size", type: "select", options: ["XS", "S", "M", "L", "XL"], required: true, variantField: true },
    { key: "color", label: "Color", type: "multi_select", options: ["Black", "White", "Blue"], required: true, variantField: true },
    { key: "fabric", label: "Fabric", type: "text" },
    { key: "gender", label: "Gender", type: "select", options: ["men", "women", "unisex"] },
    { key: "brand", label: "Brand", type: "text" }
  ] },
  { upsert: true, new: true }
);
await ProductType.findOneAndUpdate({ slug: "cosmetics" }, { name: "Cosmetics", slug: "cosmetics", merchantCategoryIds: [cosmeticsCategory!._id], isActive: true, fields: [
  { key: "brand", label: "Brand", type: "text", required: true },
  { key: "skinType", label: "Skin Type", type: "select", options: ["dry", "normal", "oily", "sensitive"] },
  { key: "shadeColor", label: "Shade Color", type: "text", variantField: true },
  { key: "volumeWeight", label: "Volume/Weight", type: "text" },
  { key: "expiryDate", label: "Expiry Date", type: "date" }
] }, { upsert: true });
const food = await ProductType.findOneAndUpdate({ slug: "food" }, { name: "Food", slug: "food", merchantCategoryIds: [restaurantCategory._id, cafeCategory._id], isActive: true, fields: [
  { key: "portionValue", label: "Portion Value", type: "number", required: true, variantField: true },
  { key: "portionUnit", label: "Portion Unit", type: "select", options: [], required: true, variantField: true },
  { key: "ingredients", label: "Ingredients", type: "textarea" },
  { key: "allergens", label: "Allergens", type: "multi_select", options: ["nuts", "dairy", "gluten"] },
  { key: "expiryDate", label: "Expiry Date", type: "date" },
  { key: "storageInstructions", label: "Storage Instructions", type: "textarea" }
] }, { upsert: true, new: true });

const fashionMerchant = await Merchant.findOneAndUpdate(
  { ownerUserId: fashionOwner._id },
  { ownerUserId: fashionOwner._id, categoryId: fashionCategory!._id, name: "Urban Deals", slug: "urban-deals", status: "approved", currencies: ["IQD", "USD"], requiresBranches: false, fulfillmentMethods: ["delivery"], city: "Baghdad", area: "Mansour", approvedBy: systemAdmin._id, approvedAt: new Date(), location: { type: "Point", coordinates: [44.3661, 33.3152] } },
  { upsert: true, new: true }
);
const cafeMerchant = await Merchant.findOneAndUpdate(
  { ownerUserId: cafeOwner._id },
  { ownerUserId: cafeOwner._id, categoryId: cafeCategory!._id, name: "Roast Point", slug: "roast-point", status: "approved", currencies: ["IQD"], requiresBranches: true, fulfillmentMethods: ["pickup", "delivery"], city: "Baghdad", area: "Karrada", approvedBy: systemAdmin._id, approvedAt: new Date(), location: { type: "Point", coordinates: [44.421, 33.302] } },
  { upsert: true, new: true }
);
await MerchantUser.updateOne({ merchantId: fashionMerchant._id, userId: fashionOwner._id }, { merchantId: fashionMerchant._id, userId: fashionOwner._id, role: "owner", permissions: ["*"] }, { upsert: true });
await MerchantUser.updateOne({ merchantId: cafeMerchant._id, userId: cafeOwner._id }, { merchantId: cafeMerchant._id, userId: cafeOwner._id, role: "owner", permissions: ["*"] }, { upsert: true });

const men = await Category.findOneAndUpdate({ productTypeId: clothes._id, slug: "men" }, { productTypeId: clothes._id, name: "Men", slug: "men", allowedPortionUnits: [], isActive: true }, { upsert: true, new: true });
const drinks = await Category.findOneAndUpdate({ productTypeId: food._id, slug: "drinks" }, { productTypeId: food._id, name: "Drinks", slug: "drinks", allowedPortionUnits: ["ml", "l"], isActive: true }, { upsert: true, new: true });
await Category.findOneAndUpdate({ productTypeId: food._id, slug: "desserts" }, { productTypeId: food._id, name: "Desserts", slug: "desserts", allowedPortionUnits: ["piece", "pack", "serving", "g"], isActive: true }, { upsert: true, new: true });
await Category.findOneAndUpdate({ productTypeId: food._id, slug: "sandwiches" }, { productTypeId: food._id, name: "Sandwiches", slug: "sandwiches", allowedPortionUnits: ["piece", "pack", "serving", "g"], isActive: true }, { upsert: true, new: true });
const branch = await Branch.findOneAndUpdate({ merchantId: cafeMerchant._id, slug: "karrada" }, { merchantId: cafeMerchant._id, name: "Karrada", slug: "karrada", city: "Baghdad", area: "Karrada", fulfillmentMethods: ["pickup", "delivery"], location: { type: "Point", coordinates: [44.421, 33.302] }, isActive: true }, { upsert: true, new: true });

const hoodie = await Product.findOneAndUpdate({ merchantId: fashionMerchant._id, slug: "black-hoodie" }, { merchantId: fashionMerchant._id, categoryId: men._id, productTypeId: clothes._id, name: "Black Hoodie", slug: "black-hoodie", status: "Published", coverImage: "/uploads/sample-hoodie.jpg", attributes: { fabric: "Cotton", gender: "unisex", brand: "Urban" } }, { upsert: true, new: true });
const latte = await Product.findOneAndUpdate({ merchantId: cafeMerchant._id, slug: "iced-latte" }, { merchantId: cafeMerchant._id, categoryId: drinks._id, productTypeId: food._id, name: "Iced Latte", slug: "iced-latte", status: "Published", coverImage: "/uploads/sample-latte.jpg", attributes: { ingredients: "Coffee, milk, ice" } }, { upsert: true, new: true });

await Inventory.updateOne({ productId: hoodie._id, branchId: null }, { merchantId: fashionMerchant._id, branchId: null, productId: hoodie._id, sku: "URB-HOOD-BLK-L", originalPrice: 45000, discountedPrice: 35000, currency: "IQD", quantityAvailable: 25, fulfillmentMethods: ["delivery"], status: "active", variant: { size: "L", color: ["Black"] } }, { upsert: true });
await Inventory.updateOne({ productId: latte._id, branchId: branch._id }, { merchantId: cafeMerchant._id, branchId: branch._id, productId: latte._id, sku: "RP-LATTE-ICED-350ML", originalPrice: 5000, discountedPrice: 3500, currency: "IQD", quantityAvailable: 40, fulfillmentMethods: ["pickup", "delivery"], status: "active", variant: { portionValue: 350, portionUnit: "ml" } }, { upsert: true });

console.log("Seed complete", { systemAdmin: systemAdmin.email, customer: customer.email });
process.exit(0);
