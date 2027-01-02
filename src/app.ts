import { PropsWithChildren } from 'react'
import './base.css'
import './app.css'

function App({ children }: PropsWithChildren<any>) {
  // children 是将要会渲染的页面
  return children
}

export default App
