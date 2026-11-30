// utilities/Json_LD.ts
import setting from "@/config/json_conf/Meta_data.json";

export default function JsonLD() {
  const publisher = {
    "@type": "Organization",
    "name": setting.site_name,
    "url": setting.domain__links,
    "logo": {
      "@type": "ImageObject",
      "url": setting.openGraph,
    },
    "sameAs": Object.values(setting.links__src.Social__links),
  };

  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": setting.site_name,
    "url": setting.domain__links,
    "publisher": publisher,
  };
}
