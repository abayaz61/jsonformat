"use client";

import Script from "next/script";

// ── WebApplication Schema ─────────────────────────────────────────────────
const webAppSchema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  "name": "JSON Formatter",
  "alternateName": ["JSONFormat.info", "JSON SQL Query Tool", "JSON Editor Online"],
  "url": "https://jsonformat.info/",
  "description":
    "Free online JSON formatter, validator and SQL query tool. Format, beautify, minify and validate JSON. Query JSON data with SQL — SELECT, WHERE, GROUP BY, ORDER BY. Tree view, syntax highlighting, 6 languages.",
  "applicationCategory": "DeveloperApplication",
  "applicationSubCategory": "Productivity",
  "operatingSystem": "Any",
  "browserRequirements": "Requires JavaScript. Requires HTML5.",
  "softwareVersion": "3.0",
  "datePublished": "2024-01-01",
  "dateModified": "2025-04-02",
  "offers": {
    "@type": "Offer",
    "price": "0",
    "priceCurrency": "USD",
    "availability": "https://schema.org/InStock",
  },
  "featureList": [
    // Core JSON features
    "JSON Formatting & Beautification",
    "JSON Validation & Error Detection",
    "JSON Minification",
    "JSON Syntax Highlighting",
    "JSON Tree View",
    // NEW: SQL Query feature
    "SQL Query on JSON Data",
    "JSON Filtering with WHERE clause",
    "JSON Sorting with ORDER BY",
    "JSON Grouping with GROUP BY",
    "JSON Table View",
    "JSON Raw Result View",
    "Query History",
    // General
    "20 Color Themes",
    "Dark Mode & Light Mode",
    "6 Language Support (EN, TR, DE, FR, IT, ZH)",
    "PWA — Works Offline",
    "Desktop App (Windows, macOS, Linux via Tauri)",
    "File Import & Export",
    "Clipboard Support",
    "Auto Format on Paste",
  ],
  "screenshot": [
    {
      "@type": "ImageObject",
      "url": "https://jsonformat.info/screenshot/desktop-1280x720.png",
      "caption": "JSON Formatter — SQL Query Tab",
    },
  ],
  "author": {
    "@type": "Organization",
    "name": "JSONFormat.info",
    "url": "https://jsonformat.info/",
  },
  "publisher": {
    "@type": "Organization",
    "name": "JSONFormat.info",
    "url": "https://jsonformat.info/",
    "logo": {
      "@type": "ImageObject",
      "url": "https://jsonformat.info/icons/icon-512x512.png",
    },
  },
  "inLanguage": ["en", "tr", "de", "fr", "it", "zh"],
  "isAccessibleForFree": true,
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "4.8",
    "ratingCount": "250",
    "bestRating": "5",
    "worstRating": "1",
  },
};

// ── Organization Schema ───────────────────────────────────────────────────
const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "JSONFormat.info",
  "url": "https://jsonformat.info/",
  "logo": {
    "@type": "ImageObject",
    "url": "https://jsonformat.info/icons/icon-512x512.png",
    "width": 512,
    "height": 512,
  },
  "sameAs": [
    "https://twitter.com/jsonformat",
  ],
  "contactPoint": {
    "@type": "ContactPoint",
    "contactType": "customer support",
    "availableLanguage": ["English", "Turkish", "German", "French", "Italian", "Chinese"],
  },
};

// ── BreadcrumbList ────────────────────────────────────────────────────────
const breadcrumbSchema = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "JSON Formatter",
      "item": "https://jsonformat.info/",
    },
  ],
};

// ── SoftwareApplication (for app stores / discovery) ─────────────────────
const softwareAppSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "JSON Formatter",
  "operatingSystem": "Windows, macOS, Linux, Web",
  "applicationCategory": "DeveloperApplication",
  "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "4.8",
    "reviewCount": "250",
  },
};

// ── HowTo Schema — Rich How-To Search Snippets ────────────────────────────
const howToSchema = {
  "@context": "https://schema.org",
  "@type": "HowTo",
  "name": "How to Format and Query JSON Online",
  "description": "Step-by-step guide to format, validate, and query JSON data using JSONFormat.info.",
  "totalTime": "PT1M",
  "step": [
    {
      "@type": "HowToStep",
      "position": 1,
      "name": "Paste your JSON data",
      "text": "Paste your unformatted or raw JSON string into the Monaco code editor.",
      "url": "https://jsonformat.info/#editor"
    },
    {
      "@type": "HowToStep",
      "position": 2,
      "name": "Click Format or press Ctrl+Shift+F",
      "text": "Click the Format button in the header toolbar to instantly beautify and indent your JSON code.",
      "url": "https://jsonformat.info/#format"
    },
    {
      "@type": "HowToStep",
      "position": 3,
      "name": "Switch to SQL Query tab to filter",
      "text": "Click on the SQL Query tab, enter SQL expressions like SELECT * FROM ? WHERE age > 20, and execute your query.",
      "url": "https://jsonformat.info/#query"
    }
  ]
};

export default function StructuredData() {
  return (
    <>
      <Script
        id="sd-webapp"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppSchema) }}
      />
      <Script
        id="sd-organization"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
      <Script
        id="sd-breadcrumb"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <Script
        id="sd-software"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareAppSchema) }}
      />
      <Script
        id="sd-howto"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howToSchema) }}
      />
    </>
  );
}
