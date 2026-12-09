 import React from "react";
import { useTranslation } from "react-i18next";

const Footer = () => {
  const { t } = useTranslation("common");
  var d = new Date();
  return (
    <div className="footer">
      <div className="copyright">
        <p>
          {t("copyrightPrefix")}{" "}
          <a href="https://shinewellsofttech.co.in/" target="_blank" rel="noreferrer">
            shinewell Softtech
          </a>{" "}
          {d.getFullYear()}
        </p>
      </div>
    </div>
  );
};

export default Footer;
