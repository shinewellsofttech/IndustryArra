import React, { useContext, useReducer, useState } from "react";
/// Scroll
import PerfectScrollbar from "react-perfect-scrollbar";
import {Collapse} from 'react-bootstrap';
/// Link
import { Link } from "react-router-dom";
import {useScrollPosition} from "@n8tb1t/use-scroll-position";
import { ThemeContext } from "../../../context/ThemeContext";
import { useTranslation } from "react-i18next";
import { MenuList } from './Menu';
import { openSidebar, scheduleSidebarClose, closeSidebarMobile } from "./sidebarHover";


const reducer = (previousState, updatedState) => ({
  ...previousState,
  ...updatedState,
});

const initialState = {
  active : "",
  activeSubmenu : "",
}




const SideBar = () => {

  const {
		iconHover,
		sidebarposition,
		headerposition,
		sidebarLayout,
  } = useContext(ThemeContext);
  
  const { t } = useTranslation("menu");
  const [state, setState] = useReducer(reducer, initialState);

 	const [hideOnScroll, setHideOnScroll] = useState(true)
	useScrollPosition(
		({ prevPos, currPos }) => {
		  const isShow = currPos.y > prevPos.y
		  if (isShow !== hideOnScroll) setHideOnScroll(isShow)
		},
		[hideOnScroll]
	)

 
	const handleMenuActive = status => {		
		setState({active : status});			
		if(state.active === status){				
			setState({active : ""});
		}   
	}
	const handleSubmenuActive = (status) => {		
		setState({activeSubmenu : status})
		if(state.activeSubmenu === status){
			setState({activeSubmenu : ""})			
		}    
	}
  //let scrollPosition = useScrollPosition();
  /// Path
  let path = window.location.pathname;
  path = path.split("/");
  path = path[path.length - 1];
  /// Active menu
  
  return (
    <div 
      onMouseEnter={openSidebar}
      onMouseLeave={() => scheduleSidebarClose()}
      className={`deznav border-right ${iconHover} ${
        sidebarposition.value === "fixed" &&
        sidebarLayout.value === "horizontal" &&
        headerposition.value === "static"
          ? hideOnScroll > 120
            ? "fixed"
            : ""
          : ""
      }`}
    >
    {/* <div
      className={`deznav ${iconHover} ${
        sidebarposition.value === "fixed" &&
        sidebarLayout.value === "horizontal" &&
        headerposition.value === "static"
          ? hideOnScroll > 120
            ? "fixed"
            : ""
          : ""
      }`}
    > */}
      
      <PerfectScrollbar className="deznav-scroll">
          <ul className="metismenu" id="menu">              
              {MenuList().map((data, index)=>{
                let menuClass = data.classsChange;
                const itemKey = data.id || data.titleKey || data.title;
                const displayTitle = data.titleKey ? t(data.titleKey, data.title) : data.title;
                  if(menuClass === "menu-title"){
                    return(
                        <li className={menuClass}  key={index} >{displayTitle}</li>
                    )
                  }else{
                    return(				
                      <li className={` ${ state.active === itemKey ? 'mm-active' : ''}`}
                        key={index} 
                      >                        
                        {data.content && data.content.length > 0 ?
                            <Link to={"#"} 
                              className="has-arrow"
                              onClick={() => {handleMenuActive(itemKey)}}
                            >								
								                {data.iconStyle}{" "}
                                <span 
                                  className={`nav-text ${data.customClass || ''}`}
                                  style={data.customClass == 'section-header-menu' ? {
                                    fontWeight: 'bold',
                                    fontSize: '16px',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px'
                                  } : {}}
                                >
                                  {displayTitle}
                                </span>
                            </Link>
                        :
                          <Link to={data.to} onClick={closeSidebarMobile}>
                              {data.iconStyle}
                              <span 
                                className={`nav-text ${data.customClass || ''}`}
                                style={data.customClass === 'section-header-menu' ? {
                                  fontWeight: 'bold',
                                  fontSize: '16px',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.5px'
                                } : {}}
                              >
                                {displayTitle}
                              </span>
                          </Link>
                        }
                        <Collapse in={state.active === itemKey ? true :false}>
                          <ul className={`${menuClass === "mm-collapse" ? "mm-show" : ""}`}>
                            {data.content && data.content.map((child, childIdx) => {
                              const childKey = child.id || child.titleKey || child.title;
                              const childLabel = child.titleKey ? t(child.titleKey, child.title) : child.title;
                              return(	
                                  <li key={childIdx}
                                    className={`${ state.activeSubmenu === childKey ? "mm-active" : ""}`}                                    
                                  >
                                    {child.content && child.content.length > 0 ?
                                        <>
                                          <Link to={"#"} className={child.hasMenu ? 'has-arrow' : ''}
                                            style={{ fontWeight: 600 }}
                                            onClick={(e) => { e.preventDefault(); handleSubmenuActive(childKey); }}
                                          >
                                            {childLabel}
                                          </Link>
                                          <Collapse in={state.activeSubmenu === childKey ? true :false}>
                                              <ul className={`${menuClass === "mm-collapse" ? "mm-show" : ""}`}>
                                                {child.content && child.content.map((subItem, subIdx) => (
                                                  <li key={subIdx}>
                                                    <Link
                                                      className={`${path.toLowerCase() === (subItem.to || '').toLowerCase() ? "mm-active" : ""}`}
                                                      to={subItem.to}
                                                      style={{ paddingLeft: '3.2rem', fontSize: '0.86rem' }}
                                                      onClick={closeSidebarMobile}
                                                    >
                                                      {subItem.titleKey ? t(subItem.titleKey, subItem.title) : subItem.title}
                                                    </Link>
                                                  </li>
                                                ))}
                                              </ul>
                                          </Collapse>
                                        </>
                                      :
                                      <Link 
                                        to={child.to} 
                                        onClick={closeSidebarMobile}
                                        className={`${path.toLowerCase() === (child.to || '').toLowerCase() ? "mm-active" : ""}`}
                                      >
                                        {childLabel}
                                      </Link>
                                    }
                                    
                                  </li>
                                
                              )
                            })}
                          </ul>
                        </Collapse>
                      </li>	
                    )
                }
              })}          
          </ul>		
       
        {/* <div className="plus-box">
          <img src={plus} alt="" />
          <h5 className="fs-18 font-w700">Add Menus</h5>
          <p className="fs-14 font-w400">Manage your food <br />and beverages menus<i className="fas fa-arrow-right ms-3"></i></p>
        </div>
        <div className="copyright">
          <p><strong>Lezato Restaurant Admin</strong> © {d.getFullYear()} All Rights Reserved</p>
          <p className="fs-12">Made with <span className="heart"
            onClick={()=>heartBlast()}
          ></span> by DexignZone</p>
        </div> */}
      </PerfectScrollbar> 
    </div>
  );
};

export default SideBar;
