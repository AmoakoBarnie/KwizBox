import { Component } from 'react'

/** Isolate renderer/model failures from the rest of the application. */
export default class MascotBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onFailure?.()
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
