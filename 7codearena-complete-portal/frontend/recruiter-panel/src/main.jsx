import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './styles/styles.css'
import './styles/recruiter-command.css'

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>)
