import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

const Error404 = () => {
  useTranslation();
   return (
      <div className="authincation">
         <div className="container">
            <div className="row justify-content-center h-100 align-items-center ">
               <div className="col-md-7">
                  <div className="form-input-content text-center error-page">
                     <h1 className="error-text fw-bold">404</h1>
                     <h4>
                        <i className="fa fa-exclamation-triangle text-warning" />{" "}{tr("\n                        The page you were looking for is not found!\n                     ")}</h4>
                     <p>{tr("\n                        You may have mistyped the address or the page may have\n                        moved.\n                     ")}</p>
                     <div>
                        <Link className="btn btn-primary" to="/dashboard">{tr("\n                           Back to Home\n                        ")}</Link>
                     </div>
                  </div>
               </div>
            </div>
         </div>
      </div>
   );
};

export default Error404;
