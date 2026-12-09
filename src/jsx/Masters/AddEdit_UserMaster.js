import React, { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import PageTitle from "../layouts/PageTitle";
import { Formik } from "formik";
import * as Yup from "yup";
import { FaUser, FaLock, FaEyeSlash, FaEye, FaEnvelope, FaPhone } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { tr } from "../../i18n/phraseTranslator";

const loginSchema = Yup.object().shape({
  username: Yup.string()
    .min(3, "Your username must consist of at least 3 characters ")
    .max(50, "Your username must consist of at least 3 characters ")
    .required("Please enter a username"),
  password: Yup.string()
    .min(5, "Your password must be at least 5 characters long")
    .max(50, "Your password must be at least 5 characters long")
    .required("Please provide a password"),
  email: Yup.string()
    .email("Invalid email address")
    .required("Please enter an email"),
  phone: Yup.string()
    .matches(
      /^[0-9]{10}$/,
      "Phone number must be 10 digits"
    )
    .required("Please enter a phone number"),
});

const AddEdit_UserMaster = () => {
  useTranslation();
  const [showPassword, setShowPassword] = useState(false);

  // State to store form data
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    email: "",
    phone: "",
  });

  return (
    <Fragment>
      <PageTitle
        activeMenu="Validation"
        motherMenu="Form"
        pageContent="Validation"
      />

      <div className="row">
        <div className="col-lg-12">
          <div className="card">
            <div className="card-header">
              <h4 className="card-title">{tr("Vertical Forms with icon")}</h4>
            </div>
            <div className="card-body">
              <div className="basic-form">
                <Formik
                  initialValues={formData}
                  enableReinitialize
                  validationSchema={loginSchema}
                  onSubmit={(values, { setSubmitting }) => {
                    setTimeout(() => {
                      alert(JSON.stringify(values, null, 2));
                      setSubmitting(false);
                    }, 400);
                  }}
                >
                  {({
                    values,
                    errors,
                    handleChange,
                    handleBlur,
                    handleSubmit,
                    isSubmitting,
                  }) => (
                    <form onSubmit={handleSubmit}>
                      <div
                        className={`form-group mb-3 ${
                          values.username
                            ? errors.username
                              ? "is-invalid"
                              : "is-valid"
                            : ""
                        }`}
                      >
                        <label className="text-label">{tr("Username")}</label>
                        <div className="input-group">
                          <span className="input-group-text ">
                            <FaUser />{" "}
                          </span>
                          <input
                            type="text"
                            className="form-control"
                            id="val-username1"
                            placeholder={tr("Enter a username..")}
                            name="username"
                            onChange={handleChange}
                            onBlur={handleBlur}
                            value={values.username}
                          />
                          <div
                            id="val-username1-error"
                            className="invalid-feedback animated fadeInUp"
                            style={{ display: "block" }}
                          >
                            {errors.username && errors.username}
                          </div>
                        </div>
                      </div>

                      {/* Password Field */}
                      <div
                        className={`form-group mb-3 ${
                          values.password
                            ? errors.password
                              ? "is-invalid"
                              : "is-valid"
                            : ""
                        }`}
                      >
                        <label className="text-label">{tr("Password *")}</label>
                        <div className="input-group transparent-append mb-2">
                          <span className="input-group-text">
                            {" "}
                            <FaLock />{" "}
                          </span>
                          <input
                            type={`${showPassword ? "text" : "password"}`}
                            className="form-control"
                            id="val-password1"
                            name="password"
                            onChange={handleChange}
                            onBlur={handleBlur}
                            value={values.password}
                            placeholder={tr("Choose a safe one..")}
                          />
                          <div
                            className="input-group-text show-validate"
                            onClick={() => setShowPassword(!showPassword)}
                          >
                            {showPassword === false ? (
                              <FaEyeSlash />
                            ) : (
                              <FaEye />
                            )}
                          </div>
                          <div
                            id="val-username1-error"
                            className="invalid-feedback animated fadeInUp"
                            style={{ display: "block" }}
                          >
                            {errors.password && errors.password}
                          </div>
                        </div>
                      </div>

                      {/* Email Field */}
                      <div
                        className={`form-group mb-3 ${
                          values.email
                            ? errors.email
                              ? "is-invalid"
                              : "is-valid"
                            : ""
                        }`}
                      >
                        <label className="text-label">{tr("Email *")}</label>
                        <div className="input-group">
                          <span className="input-group-text">
                            <FaEnvelope />
                          </span>
                          <input
                            type="email"
                            className="form-control"
                            id="val-email"
                            placeholder={tr("Enter your email")}
                            name="email"
                            onChange={handleChange}
                            onBlur={handleBlur}
                            value={values.email}
                          />
                          <div
                            id="val-email-error"
                            className="invalid-feedback animated fadeInUp"
                            style={{ display: "block" }}
                          >
                            {errors.email && errors.email}
                          </div>
                        </div>
                      </div>

                      {/* Phone Field */}
                      <div
                        className={`form-group mb-3 ${
                          values.phone
                            ? errors.phone
                              ? "is-invalid"
                              : "is-valid"
                            : ""
                        }`}
                      >
                        <label className="text-label">{tr("Phone *")}</label>
                        <div className="input-group">
                          <span className="input-group-text">
                            <FaPhone />
                          </span>
                          <input
                            type="text"
                            className="form-control"
                            id="val-phone"
                            placeholder={tr("Enter your phone number")}
                            name="phone"
                            onChange={handleChange}
                            onBlur={handleBlur}
                            value={values.phone}
                          />
                          <div
                            id="val-phone-error"
                            className="invalid-feedback animated fadeInUp"
                            style={{ display: "block" }}
                          >
                            {errors.phone && errors.phone}
                          </div>
                        </div>
                      </div>

                      {/* Checkbox */}
                      <div className="form-group mb-3">
                        <div className="form-check">
                          <input
                            id="checkbox1"
                            className="form-check-input"
                            type="checkbox"
                          />
                          <label htmlFor="checkbox1" className="form-check-label">{tr("\n                            Check me out\n                          ")}</label>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="btn me-2 btn-primary"
                        disabled={isSubmitting}
                      >{tr("\n                        Submit\n                      ")}</button>
                      <button className="btn btn-danger light">{tr("Cancel")}</button>
                    </form>
                  )}
                </Formik>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Fragment>
  );
};

export default AddEdit_UserMaster;
