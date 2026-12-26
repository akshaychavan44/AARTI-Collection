import bcrypt from "bcryptjs";
import { db, sql } from "./index";
import {
  categories,
  products,
  productImages,
  productVariants,
  inventory,
  users,
  passwordResetTokens,
  carts,
  cartItems,
  wishlists,
  wishlistItems,
  orders,
  orderItems,
  coupons,
} from "./schema";

async function seed() {
  // This repository is public, so the admin login must never stand in the code.
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    // Before the first delete, so a missing setting costs no data.
    console.error("❌ Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in your .env file first.");
    process.exit(1);
  }

  console.log("🌱 Starting database seeding for Aarti Collection Kids Clothing Shop...");

  try {
    // 1. Clean existing records in reverse order of foreign keys
    console.log("🧹 Clearing old data...");
    await db.delete(orderItems);
    await db.delete(orders);
    await db.delete(coupons);
    await db.delete(cartItems);
    await db.delete(carts);
    await db.delete(wishlistItems);
    await db.delete(wishlists);
    await db.delete(passwordResetTokens);
    await db.delete(users);
    await db.delete(inventory);
    await db.delete(productVariants);
    await db.delete(productImages);
    await db.delete(products);
    await db.delete(categories);

    // 2. Insert Categories
    console.log("📁 Inserting Categories...");
    const boysCategoryNames = [
      "T-Shirts",
      "Shirts",
      "Jeans",
      "Trousers",
      "Shorts",
      "Ethnic Wear",
      "Party Wear",
      "Jackets",
      "Rompers",
    ];

    const girlsCategoryNames = [
      "Dresses",
      "Tops",
      "Frocks",
      "Jeans",
      "Skirts",
      "Trousers",
      "Ethnic Wear",
      "Party Wear",
      "Jackets",
    ];

    const categoryInserts = [
      ...boysCategoryNames.map((name) => ({
        name,
        slug: `boys-${name.toLowerCase().replace(/\s+/g, "-")}`,
        gender: "BOYS" as const,
        description: `Trendy and comfortable ${name.toLowerCase()} for boys.`,
      })),
      ...girlsCategoryNames.map((name) => ({
        name,
        slug: `girls-${name.toLowerCase().replace(/\s+/g, "-")}`,
        gender: "GIRLS" as const,
        description: `Elegant and cute ${name.toLowerCase()} for girls.`,
      })),
    ];

    const insertedCategories = await db.insert(categories).values(categoryInserts).returning();
    const categoryMap = new Map(insertedCategories.map((c) => [`${c.gender}_${c.name}`, c.id]));

    // 3. Products Definition
    console.log("👕 Inserting Products, Variants, Images, and Inventory...");
    const sampleProducts = [
      // Product 1: Boys T-Shirt
      {
        name: "Boys Dinosaur Printed Cotton T-Shirt",
        slug: "boys-dinosaur-printed-cotton-t-shirt",
        categoryKey: "BOYS_T-Shirts",
        gender: "BOYS" as const,
        ageGroup: "3-5" as const,
        brand: "Aarti Kids",
        compareAtPrice: "699.00",
        isFeatured: true,
        description: "Soft, breathable pure cotton t-shirt featuring playful cartoon dinosaur graphics and a comfortable ribbed crew neckline. Perfect for everyday summer play.",
        images: [
          { imageUrl: "/images/products/boys-dino-tee.jpg", altText: "Boys Dinosaur Printed Cotton T-Shirt", sortOrder: 0 },
        ],
        variants: [
          { size: "3-4Y", color: "Navy Blue", price: "499.00", sku: "BOY-TSH-DINO-NB-34", stock: 15, threshold: 5 },
          { size: "4-5Y", color: "Navy Blue", price: "499.00", sku: "BOY-TSH-DINO-NB-45", stock: 3, threshold: 5 }, // LOW_STOCK
          { size: "3-4Y", color: "Olive Green", price: "499.00", sku: "BOY-TSH-DINO-OG-34", stock: 0, threshold: 5 }, // OUT_OF_STOCK
          { size: "4-5Y", color: "Olive Green", price: "499.00", sku: "BOY-TSH-DINO-OG-45", stock: 20, threshold: 5 },
        ],
      },
      // Product 2: Boys Denim Jeans
      {
        name: "Boys Slim Fit Stretchable Denim Jeans",
        slug: "boys-slim-fit-stretchable-denim-jeans",
        categoryKey: "BOYS_Jeans",
        gender: "BOYS" as const,
        ageGroup: "6-9" as const,
        brand: "Denim Craft",
        compareAtPrice: "1299.00",
        isFeatured: false,
        description: "Durable mid-wash indigo stretch denim jeans with an adjustable elastic waistband, copper rivets, and flexible stretch for active kids.",
        images: [
          { imageUrl: "/images/products/boys-stretch-denim-jeans.jpg", altText: "Boys Slim Fit Stretchable Denim Jeans", sortOrder: 0 },
        ],
        variants: [
          { size: "6-7Y", color: "Dark Blue", price: "899.00", sku: "BOY-JNS-SLIM-DB-67", stock: 12, threshold: 4 },
          { size: "8-9Y", color: "Dark Blue", price: "949.00", sku: "BOY-JNS-SLIM-DB-89", stock: 2, threshold: 4 }, // LOW_STOCK
          { size: "6-7Y", color: "Light Blue", price: "899.00", sku: "BOY-JNS-SLIM-LB-67", stock: 8, threshold: 4 },
          { size: "8-9Y", color: "Light Blue", price: "949.00", sku: "BOY-JNS-SLIM-LB-89", stock: 0, threshold: 4 }, // OUT_OF_STOCK
        ],
      },
      // Product 3: Boys Ethnic Kurta Set
      {
        name: "Boys Traditional Silk Blend Kurta Pajama Set",
        slug: "boys-traditional-silk-blend-kurta-pajama-set",
        categoryKey: "BOYS_Ethnic Wear",
        gender: "BOYS" as const,
        ageGroup: "10-13" as const,
        brand: "Aarti Festive",
        compareAtPrice: "1999.00",
        isFeatured: true,
        description: "Festive royal blue silk-blend kurta adorned with delicate golden collar embroidery, paired with crisp white cotton pajama trousers.",
        images: [
          { imageUrl: "/images/products/boys-silk-kurta-pajama.jpg", altText: "Boys Traditional Silk Blend Kurta Pajama Set", sortOrder: 0 },
        ],
        variants: [
          { size: "10-11Y", color: "Royal Blue", price: "1499.00", sku: "BOY-ETH-KUR-RB-1011", stock: 10, threshold: 3 },
          { size: "12-13Y", color: "Royal Blue", price: "1599.00", sku: "BOY-ETH-KUR-RB-1213", stock: 7, threshold: 3 },
          { size: "10-11Y", color: "Maroon", price: "1499.00", sku: "BOY-ETH-KUR-MR-1011", stock: 5, threshold: 3 },
          { size: "12-13Y", color: "Maroon", price: "1599.00", sku: "BOY-ETH-KUR-MR-1213", stock: 1, threshold: 3 }, // LOW_STOCK
        ],
      },
      // Product 4: Girls Floral Party Frock
      {
        name: "Girls Floral Layered Party Frock",
        slug: "girls-floral-layered-party-frock",
        categoryKey: "GIRLS_Frocks",
        gender: "GIRLS" as const,
        ageGroup: "3-5" as const,
        brand: "Little Princess",
        compareAtPrice: "1499.00",
        isFeatured: true,
        description: "Enchanting pastel peach fit-and-flare party frock featuring floral lace bodice, satin waist bow sash, and tiered multi-layer soft tulle net skirt.",
        images: [
          { imageUrl: "/images/products/girls-floral-party-frock.jpg", altText: "Girls Floral Layered Party Frock", sortOrder: 0 },
        ],
        variants: [
          { size: "3-4Y", color: "Peach Pink", price: "999.00", sku: "GRL-FRK-FLOR-PP-34", stock: 14, threshold: 5 },
          { size: "4-5Y", color: "Peach Pink", price: "1099.00", sku: "GRL-FRK-FLOR-PP-45", stock: 4, threshold: 5 }, // LOW_STOCK
          { size: "3-4Y", color: "Sky Blue", price: "999.00", sku: "GRL-FRK-FLOR-SB-34", stock: 18, threshold: 5 },
          { size: "4-5Y", color: "Sky Blue", price: "1099.00", sku: "GRL-FRK-FLOR-SB-45", stock: 0, threshold: 5 }, // OUT_OF_STOCK
        ],
      },
      // Product 5: Girls Embroidered Lehenga Choli
      {
        name: "Girls Festive Foil Print Lehenga Choli",
        slug: "girls-festive-foil-print-lehenga-choli",
        categoryKey: "GIRLS_Ethnic Wear",
        gender: "GIRLS" as const,
        ageGroup: "6-9" as const,
        brand: "Aarti Festive",
        compareAtPrice: "2499.00",
        isFeatured: true,
        description: "Festive magenta flared lehenga choli set adorned with gold foil traditional ethnic motifs, matching embroidered blouse, and delicate net dupatta.",
        images: [
          { imageUrl: "/images/products/girls-foil-print-lehenga.jpg", altText: "Girls Festive Foil Print Lehenga Choli", sortOrder: 0 },
        ],
        variants: [
          { size: "6-7Y", color: "Magenta", price: "1699.00", sku: "GRL-ETH-LHN-MG-67", stock: 9, threshold: 3 },
          { size: "8-9Y", color: "Magenta", price: "1799.00", sku: "GRL-ETH-LHN-MG-89", stock: 3, threshold: 3 }, // LOW_STOCK
          { size: "6-7Y", color: "Yellow", price: "1699.00", sku: "GRL-ETH-LHN-YL-67", stock: 11, threshold: 3 },
          { size: "8-9Y", color: "Yellow", price: "1799.00", sku: "GRL-ETH-LHN-YL-89", stock: 6, threshold: 3 },
        ],
      },
      // Product 6: Girls Casual Summer Dress
      {
        name: "Girls Polka Dot Cotton A-Line Dress",
        slug: "girls-polka-dot-cotton-a-line-dress",
        categoryKey: "GIRLS_Dresses",
        gender: "GIRLS" as const,
        ageGroup: "10-13" as const,
        brand: "Aarti Kids",
        compareAtPrice: "1199.00",
        isFeatured: false,
        description: "Cheerful cherry red casual summer A-line dress crafted in soft breathable cotton with classic white polka dots, flutter cap sleeves, and tiered skirt.",
        images: [
          { imageUrl: "/images/products/girls-polka-dot-dress.jpg", altText: "Girls Polka Dot Cotton A-Line Dress", sortOrder: 0 },
        ],
        variants: [
          { size: "10-11Y", color: "Red", price: "799.00", sku: "GRL-DRS-POLK-RD-1011", stock: 15, threshold: 4 },
          { size: "12-13Y", color: "Red", price: "849.00", sku: "GRL-DRS-POLK-RD-1213", stock: 0, threshold: 4 }, // OUT_OF_STOCK
          { size: "10-11Y", color: "Navy", price: "799.00", sku: "GRL-DRS-POLK-NV-1011", stock: 8, threshold: 4 },
          { size: "12-13Y", color: "Navy", price: "849.00", sku: "GRL-DRS-POLK-NV-1213", stock: 12, threshold: 4 },
        ],
      },
      // Product 7: Boys Winter Hooded Jacket
      {
        name: "Boys Colorblock Lightweight Puffer Jacket",
        slug: "boys-colorblock-lightweight-puffer-jacket",
        categoryKey: "BOYS_Jackets",
        gender: "BOYS" as const,
        ageGroup: "14-16" as const,
        brand: "Urban Kids",
        compareAtPrice: "2699.00",
        isFeatured: true,
        description: "Insulated colorblock hooded puffer jacket in navy and mustard tones with detachable fleece hood, zip pockets, and wind-resistant shell.",
        images: [
          { imageUrl: "/images/products/boys-colorblock-puffer-jacket.jpg", altText: "Boys Colorblock Lightweight Puffer Jacket", sortOrder: 0 },
        ],
        variants: [
          { size: "14-15Y", color: "Black/Grey", price: "1899.00", sku: "BOY-JCK-PUFF-BG-1415", stock: 7, threshold: 2 },
          { size: "15-16Y", color: "Black/Grey", price: "1999.00", sku: "BOY-JCK-PUFF-BG-1516", stock: 2, threshold: 2 }, // LOW_STOCK
        ],
      },
      // Product 8: Toddler Unisex Romper (0-2 age group)
      {
        name: "Baby Boys Organic Cotton Romper Suit",
        slug: "baby-boys-organic-cotton-romper-suit",
        categoryKey: "BOYS_Rompers",
        gender: "BOYS" as const,
        ageGroup: "0-2" as const,
        brand: "Aarti Baby",
        compareAtPrice: "599.00",
        isFeatured: false,
        description: "Ultra-soft certified organic ribbed cotton one-piece baby romper jumpsuit with nickel-free snaps for quick, effortless diaper changes.",
        images: [
          { imageUrl: "/images/products/baby-cotton-romper-suit.jpg", altText: "Baby Boys Organic Cotton Romper Suit", sortOrder: 0 },
        ],
        variants: [
          { size: "0-6M", color: "Sky Blue", price: "399.00", sku: "BOY-RMP-ORG-SB-06M", stock: 25, threshold: 5 },
          { size: "6-12M", color: "Sky Blue", price: "449.00", sku: "BOY-RMP-ORG-SB-612M", stock: 16, threshold: 5 },
          { size: "12-18M", color: "Sky Blue", price: "449.00", sku: "BOY-RMP-ORG-SB-1218M", stock: 1, threshold: 5 }, // LOW_STOCK
        ],
      },
      // Product 9: Teen Boys Plaid Flannel Overshirt & Denim Jeans Set (14-16 age group)
      {
        name: "Teen Boys Plaid Flannel Overshirt & Denim Set",
        slug: "teen-boys-plaid-flannel-overshirt-denim-set",
        categoryKey: "BOYS_Shirts",
        gender: "BOYS" as const,
        ageGroup: "14-16" as const,
        brand: "Urban Kids",
        compareAtPrice: "1899.00",
        isFeatured: true,
        description: "Brushed cotton plaid flannel button-down overshirt paired with an inner white cotton crewneck tee and tailored stretch denim.",
        images: [
          { imageUrl: "/images/products/teen-boy-flannel-shirt-jeans.jpg", altText: "Teen boys plaid flannel overshirt and denim set", sortOrder: 0 },
        ],
        variants: [
          { size: "14-15Y", color: "Olive Green/Navy", price: "1299.00", sku: "BOY-SET-FLAN-OL-1415", stock: 12, threshold: 3 },
          { size: "15-16Y", color: "Olive Green/Navy", price: "1399.00", sku: "BOY-SET-FLAN-OL-1516", stock: 8, threshold: 3 },
        ],
      },
      // Product 10: Teen Girls Floral Smocked Tiered Midi Dress (14-16 age group)
      {
        name: "Teen Girls Floral Smocked Tiered Midi Dress",
        slug: "teen-girls-floral-smocked-tiered-midi-dress",
        categoryKey: "GIRLS_Dresses",
        gender: "GIRLS" as const,
        ageGroup: "14-16" as const,
        brand: "Little Princess",
        compareAtPrice: "1999.00",
        isFeatured: true,
        description: "Pastel lilac floral print tiered midi dress featuring an elasticated smocked bodice, flutter cap sleeves, and cropped washed denim jacket pairing.",
        images: [
          { imageUrl: "/images/products/teen-girl-floral-smocked-dress.jpg", altText: "Teen girls floral smocked tiered midi dress", sortOrder: 0 },
        ],
        variants: [
          { size: "14-15Y", color: "Lavender Lilac", price: "1499.00", sku: "GRL-DRS-FLOR-LV-1415", stock: 15, threshold: 4 },
          { size: "15-16Y", color: "Lavender Lilac", price: "1599.00", sku: "GRL-DRS-FLOR-LV-1516", stock: 10, threshold: 4 },
        ],
      },
      // Product 11: Teen Girls Ribbed Polo Top & Linen Wide-Leg Trouser Set (14-16 age group)
      {
        name: "Teen Girls Ribbed Polo & Linen Trouser Set",
        slug: "teen-girls-ribbed-polo-linen-trouser-set",
        categoryKey: "GIRLS_Tops",
        gender: "GIRLS" as const,
        ageGroup: "14-16" as const,
        brand: "Urban Kids",
        compareAtPrice: "1799.00",
        isFeatured: false,
        description: "Sage green ribbed polo shirt with embroidered floral accent and relaxed-fit beige linen-blend utility trousers with drawstring waist.",
        images: [
          { imageUrl: "/images/products/teen-girl-ribbed-polo-trouser-set.jpg", altText: "Teen girls ribbed polo and linen trouser set", sortOrder: 0 },
        ],
        variants: [
          { size: "14-15Y", color: "Sage Green/Beige", price: "1199.00", sku: "GRL-SET-POLO-SG-1415", stock: 14, threshold: 3 },
          { size: "15-16Y", color: "Sage Green/Beige", price: "1299.00", sku: "GRL-SET-POLO-SG-1516", stock: 6, threshold: 3 },
        ],
      },
    ];

    for (const item of sampleProducts) {
      const categoryId = categoryMap.get(item.categoryKey);
      if (!categoryId) {
        console.warn(`⚠️ Category ${item.categoryKey} not found, skipping product ${item.name}`);
        continue;
      }

      // Insert Product
      const [newProduct] = await db
        .insert(products)
        .values({
          categoryId,
          name: item.name,
          slug: item.slug,
          gender: item.gender,
          ageGroup: item.ageGroup,
          brand: item.brand,
          description: item.description,
          compareAtPrice: item.compareAtPrice,
          isFeatured: (item as any).isFeatured ?? false,
        })
        .returning();

      // Insert Product Images
      if (item.images.length > 0) {
        await db.insert(productImages).values(
          item.images.map((img) => ({
            productId: newProduct.id,
            imageUrl: img.imageUrl,
            altText: img.altText,
            sortOrder: img.sortOrder,
          }))
        );
      }

      // Insert Variants & Inventory
      for (const v of item.variants) {
        const [newVariant] = await db
          .insert(productVariants)
          .values({
            productId: newProduct.id,
            size: v.size,
            color: v.color,
            price: v.price,
            sku: v.sku,
          })
          .returning();

        await db.insert(inventory).values({
          variantId: newVariant.id,
          quantity: v.stock,
          lowStockThreshold: v.threshold,
        });
      }
    }

    // 4. Seed Users (Admin & Customer)
    console.log("👤 Seeding Admin and Customer Accounts...");
    const adminPasswordHash = await bcrypt.hash(adminPassword, 10);
    const customerPasswordHash = await bcrypt.hash("Customer@12345", 10);

    const insertedUsers = await db
      .insert(users)
      .values([
        {
          name: "Aarti Collection Admin",
          email: adminEmail,
          passwordHash: adminPasswordHash,
          role: "ADMIN",
          isActive: true,
        },
        {
          name: "Priya Sharma",
          email: "customer@example.com",
          passwordHash: customerPasswordHash,
          role: "CUSTOMER",
          isActive: true,
        },
      ])
      .returning();

    // 6. Insert Promotional Coupons
    console.log("🎟️ Inserting Seed Coupons...");
    const insertedCoupons = await db
      .insert(coupons)
      .values([
        {
          code: "WELCOME10",
          discountType: "PERCENTAGE",
          discountValue: "10.00",
          minOrderAmount: "0.00",
          isActive: true,
        },
        {
          code: "AARTI50",
          discountType: "FIXED",
          discountValue: "50.00",
          minOrderAmount: "499.00",
          isActive: true,
        },
        {
          code: "KALYAN50",
          discountType: "FIXED",
          discountValue: "50.00",
          minOrderAmount: "499.00",
          isActive: true,
        },
        {
          code: "FESTIVE15",
          discountType: "PERCENTAGE",
          discountValue: "15.00",
          minOrderAmount: "999.00",
          isActive: true,
        },
      ])
      .returning();

    console.log("✅ Seeding completed successfully!");
    console.log(`   - Categories: ${insertedCategories.length}`);
    console.log(`   - Products: ${sampleProducts.length}`);
    console.log(`   - Coupons: ${insertedCoupons.length}`);
    console.log(`   - Users: ${insertedUsers.length} (Admin: ${adminEmail}, Customer: customer@example.com)`);
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  }
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
