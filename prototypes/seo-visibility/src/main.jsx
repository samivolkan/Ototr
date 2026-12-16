import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./SearchDashboard.jsx";
import "./styles.css";
import "./dashboard.css";

class ErrorBoundary extends React.Component {
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<main style={{padding:40,maxWidth:650,margin:'auto'}}><h1>Rapor yüklenemedi</h1><button onClick={()=>location.reload()}>Yenile</button></main>:this.props.children}
}
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </React.StrictMode>,
);

import './mobile.css';
import './search-live.css';
import './desk.css';
