import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

const Error503 = () => {
  useTranslation();
   return (
      <div className="authincation">
         <div className="container">
            {" "}
            <div className="row justify-content-center h-100 align-items-center">
               <div className="col-md-5">
                  <div className="form-input-content text-center error-page">
                     <h1 className="error-text fw-bold">503</h1>
                     <h4>
                        <i className="fa fa-times-circle text-danger" />{tr(" Service\n                        Unavailable\n                     ")}</h4>
                     <p>{tr("Sorry, we are under maintenance!")}</p>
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

export default Error503;
