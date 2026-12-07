// Footer.jsx — Clean light premium footer matching DevStudio layout
import React from "react";
import styles from "./Footer.module.css";

const Footer = () => {
  const currentYear = new Date().getFullYear();

  const columns = [
    {
      title: "Platform",
      links: [
        { label: "AI symptom triage", href: "#triage" },
        { label: "Video consultations", href: "#platform" },
        { label: "Schedule booking", href: "#platform" },
        { label: "Digital prescriptions", href: "#platform" },
      ],
    },
    {
      title: "For doctors",
      links: [
        { label: "Doctor dashboard", href: "#doctors" },
        { label: "Patient management", href: "#doctors" },
        { label: "Clinical analytics", href: "#doctors" },
        { label: "Availability settings", href: "#doctors" },
      ],
    },
    {
      title: "Documentation",
      links: [
        { label: "Overview", href: "#about" },
        { label: "System architecture", href: "#architecture" },
        { label: "Technical whitepaper", href: "/whitepaper.pdf" },
        { label: "Source repository", href: "#github" },
      ],
    },
    {
      title: "Compliance",
      links: [
        { label: "Privacy policy", href: "#privacy" },
        { label: "Terms of service", href: "#terms" },
        { label: "HIPAA alignment", href: "#hipaa" },
        { label: "Cookie notice", href: "#cookie" },
      ],
    },
  ];

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        {/* Left Side: Brand and Copyright */}
        <div className={styles.brandSection}>
          <div className={styles.brand}>
            <img
              src="/logo-svg.svg"
              alt="eSanjeevani Logo"
              className={styles.logoImg}
              width="24"
              height="24"
            />
            <span className={styles.brandName}>eSanjeevani</span>
          </div>
          <p className={styles.copyright}>
            © {currentYear} eSanjeevani. All rights reserved.
          </p>
        </div>

        {/* Right Side: Links Grid */}
        <div className={styles.linksGrid}>
          {columns.map((col) => (
            <div key={col.title} className={styles.column}>
              <h4 className={styles.columnTitle}>{col.title}</h4>
              <ul className={styles.linkList}>
                {col.links.map((link) => (
                  <li key={link.label}>
                    <a href={link.href} className={styles.link}>
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Faint Background Watermark Text */}
      <div className={styles.watermarkContainer}>
        <div className={styles.watermarkText}>eSanjeevani</div>
      </div>
    </footer>
  );
};

export default Footer;
