import React, { useState, useEffect } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  Menu,
  X,
  LayoutDashboard,
  Calendar,
  Users,
  FileText,
  BarChart3,
  Settings,
  HelpCircle,
  LogOut,
  ChevronDown,
  ChevronUp,
  Info,
} from "lucide-react";
import { formatDoctorName, getDoctorInitials } from "../../utils/doctorUtils";
import styles from "./DoctorSidebar.module.css";

const navSections = [
  {
    label: "Overview",
    items: [
      { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
      { to: "/doctor-dashboard/schedule", icon: Calendar, label: "Schedule" },
      { to: "/doctor-dashboard/patients", icon: Users, label: "My patients" },
    ],
  },
  {
    label: "Practice",
    items: [
      {
        to: "/doctor-dashboard/records",
        icon: FileText,
        label: "Clinical records",
      },
      {
        to: "/doctor-dashboard/analytics",
        icon: BarChart3,
        label: "Analytics",
      },
    ],
  },
  {
    label: "Support",
    items: [
      { to: "/doctor-dashboard/settings", icon: Settings, label: "Settings" },
      {
        to: "/doctor-dashboard/help",
        icon: HelpCircle,
        label: "Help center",
      },
    ],
  },
];

export default function DoctorSidebar({
  user,
  onLogout,
  isProfileIncomplete = false,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState({});
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => { setIsOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (isOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  const toggleSection = (label) =>
    setCollapsed((prev) => ({ ...prev, [label]: !prev[label] }));

  const handleProfileClick = () => {
    navigate("/doctor-profile-edit");
  };

  const getCachedName = () => {
    try {
      const userObj = JSON.parse(localStorage.getItem("user"));
      return userObj?.name || "Doctor";
    } catch (e) {
      return "Doctor";
    }
  };

  const rawName = user?.name || getCachedName();
  const displayName = formatDoctorName(rawName);
  const initials = getDoctorInitials(rawName);

  return (
    <>
      <button
        className={styles.hamburger}
        onClick={() => setIsOpen((o) => !o)}
        aria-label={isOpen ? "Close menu" : "Open menu"}
      >
        {isOpen ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
      </button>
      <div
        className={`${styles.backdrop} ${isOpen ? styles.visible : ""}`}
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={`${styles.sidebar} ${isOpen ? styles.open : ""}`}
      >
      {/* Profile Incomplete Banner */}
      {isProfileIncomplete && (
        <div className={styles.lockBanner}>
          <Info size={14} strokeWidth={1.5} className={styles.lockIcon} />
          <p>Complete your profile details in Settings</p>
        </div>
      )}

      {/* Logo */}
      <div className={styles.logoHeader}>
        <Link to="/" className={styles.logo} aria-label="eSanjeevani home">
          <img
            src="/logo-svg.svg"
            alt="eSanjeevani Logo"
            className={styles.logoImage}
            width="24"
            height="24"
          />
          <span className={styles.logoText}>eSanjeevani</span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className={styles.nav}>
        {navSections.map((section) => (
          <div key={section.label} className={styles.navSection}>
            <button
              className={styles.sectionHeader}
              onClick={() => toggleSection(section.label)}
            >
              <span className={styles.sectionLabel}>{section.label}</span>
              {collapsed[section.label] ? (
                <ChevronDown size={14} strokeWidth={1.5} />
              ) : (
                <ChevronUp size={14} strokeWidth={1.5} />
              )}
            </button>

            {!collapsed[section.label] && (
              <ul className={styles.navList}>
                {section.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === "/dashboard"}
                      className={({ isActive }) =>
                        `${styles.navItem} ${isActive ? styles.navItemActive : ""}`
                      }
                    >
                      <item.icon size={16} strokeWidth={1.5} className={styles.navIcon} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </nav>

      {/* Bottom: User Info + Logout */}
      <div className={styles.bottomSection}>
        <div
          className={styles.userCard}
          onClick={handleProfileClick}
          title="Click to edit profile and workspace settings"
        >
          <div className={styles.userAvatar}>{initials}</div>
          <div className={styles.userInfo}>
            <p className={styles.userName}>{displayName}</p>
            <p className={styles.userRole}>Doctor</p>
          </div>
        </div>

        <button className={styles.logoutBtn} onClick={onLogout}>
          <LogOut size={16} strokeWidth={1.5} />
          <span>Sign out</span>
        </button>
      </div>
      </aside>
    </>
  );
}
