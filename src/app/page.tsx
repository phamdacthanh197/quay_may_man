'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Sparkles, History, Settings, Trophy, Gift, Star, PartyPopper, RotateCcw, Plus, Trash2, Upload, FileSpreadsheet, Download, Undo2, X, Check, AlertCircle } from 'lucide-react'
import Image from 'next/image'
import * as XLSX from 'xlsx'

interface Prize {
  id: string
  text: string
  color: string
  probability: number
}

interface SpinResult {
  id: string
  prize: string
  timestamp: Date
}

// Brand colors from logo
const BRAND_BLUE = '#1475f7'
const BRAND_PURPLE = '#6c19ef'
const BRAND_BLUE_LIGHT = '#4a91f9'
const BRAND_PURPLE_LIGHT = '#8b3cf7'

// Helper functions - moved outside component
function lightenColor(color: string, percent: number): string {
  const num = parseInt(color.replace('#', ''), 16)
  const amt = Math.round(2.55 * percent)
  const R = Math.min(255, (num >> 16) + amt)
  const G = Math.min(255, ((num >> 8) & 0x00ff) + amt)
  const B = Math.min(255, (num & 0x0000ff) + amt)
  return `#${(0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1)}`
}

function getContrastColor(hexcolor: string): string {
  const r = parseInt(hexcolor.slice(1, 3), 16)
  const g = parseInt(hexcolor.slice(3, 5), 16)
  const b = parseInt(hexcolor.slice(5, 7), 16)
  const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000
  return yiq >= 128 ? '#000000' : '#ffffff'
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2)
}

const defaultPrizes: Prize[] = [
  { id: '1', text: '🎉 Giải Nhất', color: BRAND_BLUE, probability: 5 },
  { id: '2', text: '🏆 Giải Nhì', color: BRAND_PURPLE, probability: 10 },
  { id: '3', text: '🥈 Giải Ba', color: BRAND_BLUE_LIGHT, probability: 15 },
  { id: '4', text: '🎁 Voucher 50K', color: BRAND_PURPLE_LIGHT, probability: 20 },
  { id: '5', text: '🌟 Voucher 20K', color: '#60a5fa', probability: 25 },
  { id: '6', text: '🍀 May Mắn Lần Sau', color: '#a78bfa', probability: 10 },
  { id: '7', text: '💫 Thưởng Bất Ngờ', color: '#3b82f6', probability: 10 },
  { id: '8', text: '🎈 Quay Lại Nhé', color: '#8b5cf6', probability: 5 },
]

const HISTORY_KEY = 'lucky-wheel-history'
const PRIZES_KEY = 'lucky-wheel-prizes'
const REMOVED_PRIZES_KEY = 'lucky-wheel-removed-prizes'
const REMOVE_AFTER_WIN_KEY = 'lucky-wheel-remove-after-win'

export default function LuckyWheel() {
  const [prizes, setPrizes] = useState<Prize[]>(defaultPrizes)
  const [removedPrizes, setRemovedPrizes] = useState<Prize[]>([])
  const [removeAfterWin, setRemoveAfterWin] = useState(false)
  const [isSpinning, setIsSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [result, setResult] = useState<Prize | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [history, setHistory] = useState<SpinResult[]>([])
  const [showHistory, setShowHistory] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [shake, setShake] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const audioContextRef = useRef<AudioContext | null>(null)

  // Import Excel states
  const [showImport, setShowImport] = useState(false)
  const [importMode, setImportMode] = useState<'players' | 'products'>('players')
  const [importPreview, setImportPreview] = useState<Prize[]>([])
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Load saved data
  useEffect(() => {
    const savedHistory = localStorage.getItem(HISTORY_KEY)
    const savedPrizes = localStorage.getItem(PRIZES_KEY)
    const savedRemovedPrizes = localStorage.getItem(REMOVED_PRIZES_KEY)
    const savedRemoveAfterWin = localStorage.getItem(REMOVE_AFTER_WIN_KEY)

    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory))
      } catch (e) {
        console.error('Failed to load history:', e)
      }
    }

    if (savedPrizes) {
      try {
        setPrizes(JSON.parse(savedPrizes))
      } catch (e) {
        console.error('Failed to load prizes:', e)
      }
    }

    if (savedRemovedPrizes) {
      try {
        setRemovedPrizes(JSON.parse(savedRemovedPrizes))
      } catch (e) {
        console.error('Failed to load removed prizes:', e)
      }
    }

    if (savedRemoveAfterWin) {
      setRemoveAfterWin(savedRemoveAfterWin === 'true')
    }
  }, [])

  // Save history
  useEffect(() => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  }, [history])

  // Save prizes
  useEffect(() => {
    localStorage.setItem(PRIZES_KEY, JSON.stringify(prizes))
  }, [prizes])

  // Save removed prizes
  useEffect(() => {
    localStorage.setItem(REMOVED_PRIZES_KEY, JSON.stringify(removedPrizes))
  }, [removedPrizes])

  // Save removeAfterWin setting
  useEffect(() => {
    localStorage.setItem(REMOVE_AFTER_WIN_KEY, String(removeAfterWin))
  }, [removeAfterWin])

  // Draw wheel on canvas
  const drawWheel = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const centerX = canvas.width / 2
    const centerY = canvas.height / 2
    const radius = Math.min(centerX, centerY) - 10

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (prizes.length === 0) {
      // Draw empty wheel message
      ctx.fillStyle = '#f0f0f0'
      ctx.beginPath()
      ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI)
      ctx.fill()
      ctx.fillStyle = '#666'
      ctx.font = 'bold 16px Arial'
      ctx.textAlign = 'center'
      ctx.fillText('Không có giải thưởng', centerX, centerY)
      return
    }

    const segmentAngle = (2 * Math.PI) / prizes.length

    prizes.forEach((prize) => {
      const index = prizes.indexOf(prize)
      const startAngle = index * segmentAngle - Math.PI / 2
      const endAngle = startAngle + segmentAngle

      // Draw segment
      ctx.beginPath()
      ctx.moveTo(centerX, centerY)
      ctx.arc(centerX, centerY, radius, startAngle, endAngle)
      ctx.closePath()

      // Fill with gradient
      const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius)
      gradient.addColorStop(0, lightenColor(prize.color, 20))
      gradient.addColorStop(1, prize.color)
      ctx.fillStyle = gradient
      ctx.fill()

      // Draw border
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 3
      ctx.stroke()

      // Draw text
      ctx.save()
      ctx.translate(centerX, centerY)
      ctx.rotate(startAngle + segmentAngle / 2)
      ctx.textAlign = 'right'
      ctx.fillStyle = getContrastColor(prize.color)
      ctx.font = 'bold 14px Arial'
      ctx.shadowColor = 'rgba(0,0,0,0.3)'
      ctx.shadowBlur = 2
      ctx.fillText(prize.text, radius - 20, 5)
      ctx.restore()
    })

    // Draw center circle
    ctx.beginPath()
    ctx.arc(centerX, centerY, 45, 0, 2 * Math.PI)
    const centerGradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, 45)
    centerGradient.addColorStop(0, '#ffffff')
    centerGradient.addColorStop(1, '#f0f0f0')
    ctx.fillStyle = centerGradient
    ctx.fill()
    ctx.strokeStyle = '#ddd'
    ctx.lineWidth = 3
    ctx.stroke()

    // Draw outer ring with brand colors
    ctx.beginPath()
    ctx.arc(centerX, centerY, radius + 5, 0, 2 * Math.PI)
    const ringGradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
    ringGradient.addColorStop(0, BRAND_BLUE)
    ringGradient.addColorStop(0.5, BRAND_PURPLE)
    ringGradient.addColorStop(1, BRAND_BLUE)
    ctx.strokeStyle = ringGradient
    ctx.lineWidth = 8
    ctx.stroke()

    // Draw decorative dots
    const dotCount = 24
    for (let i = 0; i < dotCount; i++) {
      const angle = (i * 2 * Math.PI) / dotCount
      const x = centerX + (radius + 5) * Math.cos(angle)
      const y = centerY + (radius + 5) * Math.sin(angle)
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, 2 * Math.PI)
      ctx.fillStyle = i % 2 === 0 ? '#fff' : BRAND_BLUE
      ctx.fill()
    }
  }, [prizes])

  useEffect(() => {
    drawWheel()
  }, [drawWheel])

  // Play sound
  const playSound = useCallback((type: 'spin' | 'win') => {
    if (typeof window === 'undefined') return

    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      }

      const ctx = audioContextRef.current
      const oscillator = ctx.createOscillator()
      const gainNode = ctx.createGain()

      oscillator.connect(gainNode)
      gainNode.connect(ctx.destination)

      if (type === 'spin') {
        oscillator.frequency.setValueAtTime(200, ctx.currentTime)
        oscillator.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.1)
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime)
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1)
        oscillator.start(ctx.currentTime)
        oscillator.stop(ctx.currentTime + 0.1)
      } else {
        oscillator.frequency.setValueAtTime(523.25, ctx.currentTime)
        oscillator.frequency.setValueAtTime(659.25, ctx.currentTime + 0.1)
        oscillator.frequency.setValueAtTime(783.99, ctx.currentTime + 0.2)
        gainNode.gain.setValueAtTime(0.2, ctx.currentTime)
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3)
        oscillator.start(ctx.currentTime)
        oscillator.stop(ctx.currentTime + 0.3)
      }
    } catch (e) {
      console.log('Audio not supported:', e)
    }
  }, [])

  // Spin the wheel
  const spinWheel = useCallback(() => {
    if (isSpinning || prizes.length === 0) return

    setIsSpinning(true)
    setShowResult(false)
    playSound('spin')

    // Calculate weighted random
    const totalWeight = prizes.reduce((sum, p) => sum + p.probability, 0)
    let random = Math.random() * totalWeight
    let selectedIndex = 0

    for (let i = 0; i < prizes.length; i++) {
      random -= prizes[i].probability
      if (random <= 0) {
        selectedIndex = i
        break
      }
    }

    // Calculate rotation
    const segmentAngle = 360 / prizes.length
    const targetAngle = 360 - (selectedIndex * segmentAngle + segmentAngle / 2)
    const spins = 5 + Math.floor(Math.random() * 3)
    const totalRotation = spins * 360 + targetAngle

    // Animate
    const startRotation = rotation % 360
    const duration = 4000
    const startTime = Date.now()

    const animate = () => {
      const elapsed = Date.now() - startTime
      const progress = Math.min(elapsed / duration, 1)

      // Easing function (ease-out-cubic)
      const eased = 1 - Math.pow(1 - progress, 3)

      const currentRotation = startRotation + (totalRotation - startRotation) * eased
      setRotation(currentRotation)

      if (progress < 1) {
        requestAnimationFrame(animate)
      } else {
        // Spin complete
        setIsSpinning(false)
        const wonPrize = prizes[selectedIndex]
        setResult(wonPrize)

        // Shake effect
        setShake(true)
        setTimeout(() => setShake(false), 500)

        // Show result
        setTimeout(() => {
          setShowResult(true)
          playSound('win')

          // Add to history
          const newResult: SpinResult = {
            id: Date.now().toString(),
            prize: wonPrize.text,
            timestamp: new Date()
          }
          setHistory(prev => [newResult, ...prev].slice(0, 50))

          // Remove prize if enabled
          if (removeAfterWin) {
            setRemovedPrizes(prev => [...prev, wonPrize])
            setPrizes(prev => prev.filter(p => p.id !== wonPrize.id))
          }
        }, 300)
      }
    }

    requestAnimationFrame(animate)
  }, [isSpinning, prizes, rotation, playSound, removeAfterWin])

  // Reset wheel
  const resetWheel = () => {
    setRotation(0)
    setResult(null)
    setShowResult(false)
  }

  // Update prize
  const updatePrize = (id: string, field: keyof Prize, value: string | number) => {
    setPrizes(prev => prev.map(p =>
      p.id === id ? { ...p, [field]: value } : p
    ))
  }

  // Add new prize
  const addPrize = () => {
    const colors = [BRAND_BLUE, BRAND_PURPLE, BRAND_BLUE_LIGHT, BRAND_PURPLE_LIGHT, '#60a5fa', '#a78bfa', '#3b82f6', '#8b5cf6']
    const newPrize: Prize = {
      id: generateId(),
      text: '🎁 Giải Mới',
      color: colors[prizes.length % colors.length],
      probability: 10
    }
    setPrizes(prev => [...prev, newPrize])
  }

  // Delete prize
  const deletePrize = (id: string) => {
    if (prizes.length <= 2) return
    setPrizes(prev => prev.filter(p => p.id !== id))
  }

  // Reset to default
  const resetToDefault = () => {
    setPrizes(defaultPrizes)
    setRemovedPrizes([])
    setHistory([])
  }

  // Restore removed prize
  const restorePrize = (prize: Prize) => {
    setRemovedPrizes(prev => prev.filter(p => p.id !== prize.id))
    setPrizes(prev => [...prev, prize])
  }

  // Restore all removed prizes
  const restoreAllPrizes = () => {
    setPrizes(prev => [...prev, ...removedPrizes])
    setRemovedPrizes([])
  }

  // Parse Excel file
  const parseExcelFile = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer)
        const workbook = XLSX.read(data, { type: 'array' })
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][]

        // Skip header row if exists
        const hasHeader = jsonData[0]?.[0]?.toString().toLowerCase().includes('tên') ||
          jsonData[0]?.[0]?.toString().toLowerCase().includes('name') ||
          jsonData[0]?.[0]?.toString().toLowerCase().includes('stt')

        const startIndex = hasHeader ? 1 : 0
        const rows = jsonData.slice(startIndex)

        const colors = [BRAND_BLUE, BRAND_PURPLE, BRAND_BLUE_LIGHT, BRAND_PURPLE_LIGHT, '#60a5fa', '#a78bfa', '#3b82f6', '#8b5cf6']
        const errors: string[] = []
        const previewItems: Prize[] = []
        const existingNames = new Set(prizes.map(p => p.text.toLowerCase()))
        const newNames = new Set<string>()

        rows.forEach((row, index) => {
          if (!row || row.length === 0) return

          const name = row[0]?.toString().trim()
          if (!name) {
            errors.push(`Dòng ${startIndex + index + 1}: Tên không được để trống`)
            return
          }

          if (existingNames.has(name.toLowerCase()) || newNames.has(name.toLowerCase())) {
            errors.push(`Dòng ${startIndex + index + 1}: Tên "${name}" đã tồn tại`)
            return
          }

          newNames.add(name.toLowerCase())

          if (importMode === 'players') {
            // Player mode: just name
            previewItems.push({
              id: generateId(),
              text: name,
              color: colors[previewItems.length % colors.length],
              probability: Math.round(100 / (rows.filter(r => r && r[0]).length))
            })
          } else {
            // Product mode: name, color (optional), probability (optional)
            let color = row[1]?.toString().trim() || colors[previewItems.length % colors.length]
            // Validate color
            if (!color.startsWith('#') && !color.startsWith('rgb')) {
              color = colors[previewItems.length % colors.length]
            }

            let probability = 10
            if (row[2]) {
              const prob = parseInt(row[2].toString())
              if (!isNaN(prob) && prob > 0 && prob <= 100) {
                probability = prob
              }
            }

            previewItems.push({
              id: generateId(),
              text: name,
              color,
              probability
            })
          }
        })

        if (previewItems.length === 0 && errors.length === 0) {
          errors.push('File Excel không có dữ liệu hợp lệ')
        }

        setImportPreview(previewItems)
        setImportErrors(errors)
      } catch (error) {
        console.error('Error parsing Excel:', error)
        setImportErrors(['Không thể đọc file Excel. Vui lòng kiểm tra định dạng file.'])
        setImportPreview([])
      }
    }
    reader.readAsArrayBuffer(file)
  }, [importMode, prizes])

  // Handle file drop
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const files = e.dataTransfer.files
    if (files.length > 0) {
      const file = files[0]
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        parseExcelFile(file)
      } else {
        setImportErrors(['Vui lòng chọn file Excel (.xlsx hoặc .xls)'])
        setImportPreview([])
      }
    }
  }, [parseExcelFile])

  // Handle file input change
  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      parseExcelFile(files[0])
    }
  }, [parseExcelFile])

  // Confirm import
  const confirmImport = useCallback(() => {
    if (importPreview.length === 0) return

    if (importMode === 'players') {
      // Replace all prizes with players
      setPrizes(importPreview)
    } else {
      // Add products to existing prizes
      setPrizes(prev => [...prev, ...importPreview])
    }

    // Reset import state
    setImportPreview([])
    setImportErrors([])
    setShowImport(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [importPreview, importMode])

  // Cancel import
  const cancelImport = useCallback(() => {
    setImportPreview([])
    setImportErrors([])
    setShowImport(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [])

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-800 to-blue-700 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(20)].map((_, i) => (
          <div
            key={i}
            className="absolute animate-float"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 5}s`,
              animationDuration: `${5 + Math.random() * 5}s`
            }}
          >
            <Star className="w-4 h-4 text-blue-300/30" fill="currentColor" />
          </div>
        ))}
      </div>

      <div className="container mx-auto px-4 py-6 relative z-10">
        {/* Header with Logo */}
        <header className="text-center mb-8">
          {/* Logo */}
          <div className="flex justify-center mb-4">
            <div className="relative w-24 h-24 md:w-32 md:h-32 animate-pulse-slow">
              <Image
                src="/logo.png"
                alt="Logo"
                fill
                className="object-contain drop-shadow-2xl"
                priority
              />
            </div>
          </div>
          <div className="text-white text-2xl font-bold">INFINILAB</div>
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-2 drop-shadow-lg">
            <Sparkles className="inline-block mr-2 text-yellow-400 animate-pulse" />

            Vòng Quay May Mắn
            <Sparkles className="inline-block ml-2 text-yellow-400 animate-pulse" />
          </h1>
          <p className="text-white/80 text-lg">Quay và nhận giải thưởng hấp dẫn!</p>
        </header>

        <div className="flex flex-col lg:flex-row gap-6 justify-center items-start">
          {/* Main Wheel Section */}
          <div className="flex flex-col items-center">
            {/* Wheel Container */}
            <div className={`relative ${shake ? 'animate-shake' : ''}`}>
              {/* Pointer */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-2 z-20">
                <div className="w-0 h-0 border-l-[20px] border-l-transparent border-r-[20px] border-r-transparent border-t-[40px] drop-shadow-lg" style={{ borderTopColor: BRAND_BLUE }} />
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[24px]" style={{ borderTopColor: BRAND_BLUE_LIGHT }} />
              </div>

              {/* Canvas Wheel */}
              <div
                className="relative transition-transform"
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transition: isSpinning ? 'none' : 'transform 0.1s ease-out'
                }}
              >
                <canvas
                  ref={canvasRef}
                  width={400}
                  height={400}
                  className="drop-shadow-2xl"
                />
              </div>

              {/* Center Button */}
              <button
                onClick={spinWheel}
                disabled={isSpinning || prizes.length === 0}
                className={`
                  absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2
                  w-20 h-20 rounded-full
                  bg-gradient-to-br from-blue-500 to-purple-600
                  text-white font-bold text-lg
                  shadow-lg hover:shadow-xl
                  transform hover:scale-105 active:scale-95
                  transition-all duration-200
                  border-4 border-white
                  ${isSpinning || prizes.length === 0 ? 'animate-pulse cursor-not-allowed opacity-70' : 'hover:from-blue-600 hover:to-purple-700'}
                `}
              >
                {isSpinning ? '...' : prizes.length === 0 ? '---' : 'QUAY'}
              </button>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 mt-6 flex-wrap justify-center">
              <Button
                variant="secondary"
                onClick={resetWheel}
                disabled={isSpinning}
                className="bg-white/20 hover:bg-white/30 text-white border-white/30"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                Reset
              </Button>
              <Button
                variant="secondary"
                onClick={() => setShowHistory(true)}
                className="bg-white/20 hover:bg-white/30 text-white border-white/30"
              >
                <History className="w-4 h-4 mr-2" />
                Lịch Sử
              </Button>
              <Button
                variant="secondary"
                onClick={() => setShowSettings(true)}
                className="bg-white/20 hover:bg-white/30 text-white border-white/30"
              >
                <Settings className="w-4 h-4 mr-2" />
                Tùy Chỉnh
              </Button>
            </div>
          </div>

          {/* Prize List Side Panel */}
          <div className="w-full lg:w-80 space-y-4">
            <Card className="bg-white/10 backdrop-blur-sm border-white/20">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  <Gift className="w-5 h-5" style={{ color: BRAND_BLUE_LIGHT }} />
                  Danh Sách Giải Thưởng
                  {removeAfterWin && (
                    <Badge variant="secondary" className="ml-2 text-xs">Tự xóa</Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {prizes.length === 0 ? (
                  <div className="text-center py-8 text-white/60">
                    <AlertCircle className="w-12 h-12 mx-auto mb-2" />
                    <p>Không còn giải thưởng</p>
                    <Button
                      variant="link"
                      onClick={restoreAllPrizes}
                      disabled={removedPrizes.length === 0}
                      className="text-white/80 mt-2"
                    >
                      Khôi phục giải thưởng
                    </Button>
                  </div>
                ) : (
                  <ScrollArea className="h-64">
                    <div className="space-y-2">
                      {prizes.map((prize, index) => (
                        <div
                          key={prize.id}
                          className="flex items-center gap-3 p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                        >
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm shadow"
                            style={{ backgroundColor: prize.color }}
                          >
                            {index + 1}
                          </div>
                          <div className="flex-1">
                            <p className="text-white text-sm font-medium truncate">{prize.text}</p>
                            <p className="text-white/60 text-xs">Xác suất: {prize.probability}%</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>

            {/* Removed Prizes Card */}
            {removedPrizes.length > 0 && (
              <Card className="bg-white/10 backdrop-blur-sm border-white/20">
                <CardHeader className="pb-2">
                  <CardTitle className="text-white flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <Trash2 className="w-4 h-4 text-red-400" />
                      Đã Loại Bỏ ({removedPrizes.length})
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={restoreAllPrizes}
                      className="text-white/80 hover:text-white hover:bg-white/10 h-7"
                    >
                      <Undo2 className="w-3 h-3 mr-1" />
                      Khôi phục tất cả
                    </Button>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-32">
                    <div className="space-y-1">
                      {removedPrizes.map((prize) => (
                        <div
                          key={prize.id}
                          className="flex items-center justify-between p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
                        >
                          <div className="flex items-center gap-2 flex-1">
                            <div
                              className="w-6 h-6 rounded-full"
                              style={{ backgroundColor: prize.color }}
                            />
                            <span className="text-white/80 text-xs truncate">{prize.text}</span>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => restorePrize(prize)}
                            className="h-6 w-6 p-0 text-white/60 hover:text-white hover:bg-white/10"
                          >
                            <Undo2 className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Result Modal */}
      <Dialog open={showResult} onOpenChange={setShowResult}>
        <DialogContent className="sm:max-w-md bg-gradient-to-br from-blue-600 to-purple-600 border-0 text-white">
          <DialogHeader>
            <DialogTitle className="text-center text-2xl flex items-center justify-center gap-2">
              <PartyPopper className="w-8 h-8 text-yellow-400" />
              Chúc Mừng!
              <PartyPopper className="w-8 h-8 text-yellow-400" />
            </DialogTitle>
          </DialogHeader>
          <div className="text-center py-6">
            <div className="inline-block p-6 rounded-full bg-white/20 mb-4 animate-bounce">
              <Trophy className="w-16 h-16 text-yellow-400" />
            </div>
            <DialogDescription className="text-white/90 text-lg mb-2">
              Bạn đã trúng:
            </DialogDescription>
            <p className="text-3xl font-bold text-yellow-300 animate-pulse">
              {result?.text}
            </p>
            {removeAfterWin && result && (
              <p className="text-white/60 text-sm mt-2">
                Giải thưởng này đã được loại bỏ khỏi vòng quay
              </p>
            )}
          </div>
          <div className="flex justify-center gap-3">
            <Button
              onClick={() => setShowResult(false)}
              className="bg-white/20 hover:bg-white/30 text-white border-white/30"
            >
              Đóng
            </Button>
            <Button
              onClick={() => {
                setShowResult(false)
                setTimeout(spinWheel, 300)
              }}
              disabled={prizes.length === 0}
              className="bg-yellow-500 hover:bg-yellow-600 text-black font-semibold"
            >
              Quay Tiếp
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* History Modal */}
      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="sm:max-w-md bg-white/95 backdrop-blur-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="w-5 h-5" style={{ color: BRAND_PURPLE }} />
              Lịch Sử Quay
            </DialogTitle>
          </DialogHeader>
          <ScrollArea className="h-80">
            {history.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <Star className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                <p>Chưa có lịch sử quay</p>
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((item, index) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors"
                  >
                    <Badge variant={index === 0 ? 'default' : 'secondary'} className={index === 0 ? '' : ''} style={index === 0 ? { backgroundColor: BRAND_BLUE } : {}}>
                      #{history.length - index}
                    </Badge>
                    <div className="flex-1">
                      <p className="font-medium text-gray-800">{item.prize}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(item.timestamp).toLocaleString('vi-VN')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
          {history.length > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setHistory([])}
              className="w-full"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Xóa Lịch Sử
            </Button>
          )}
        </DialogContent>
      </Dialog>

      {/* Settings Modal */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white/95 backdrop-blur-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5" style={{ color: BRAND_PURPLE }} />
              Tùy Chỉnh Giải Thưởng
            </DialogTitle>
          </DialogHeader>

          {/* Remove after win toggle */}
          <div className="p-4 rounded-lg bg-gray-50 mb-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="font-medium">Loại bỏ sau khi trúng</Label>
                <p className="text-xs text-gray-500 mt-1">Giải thưởng đã trúng sẽ tự động bị xóa khỏi vòng quay</p>
              </div>
              <Switch
                checked={removeAfterWin}
                onCheckedChange={setRemoveAfterWin}
              />
            </div>
          </div>

          {/* Import Excel Button */}
          <Button
            variant="outline"
            className="w-full mb-4"
            onClick={() => setShowImport(true)}
          >
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Import từ Excel
          </Button>

          <Separator className="my-4" />

          <ScrollArea className="h-64">
            <div className="space-y-4">
              {prizes.map((prize) => (
                <div key={prize.id} className="p-3 rounded-lg border bg-gray-50">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs text-gray-500">Tên giải thưởng</Label>
                      <Input
                        value={prize.text}
                        onChange={(e) => updatePrize(prize.id, 'text', e.target.value)}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-gray-500">Màu sắc</Label>
                      <div className="flex gap-2 mt-1">
                        <Input
                          type="color"
                          value={prize.color}
                          onChange={(e) => updatePrize(prize.id, 'color', e.target.value)}
                          className="w-12 h-10 p-1 cursor-pointer"
                        />
                        <Input
                          value={prize.color}
                          onChange={(e) => updatePrize(prize.id, 'color', e.target.value)}
                          className="flex-1"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <Label className="text-xs text-gray-500">Xác suất (%) - Tổng: {prizes.reduce((s, p) => s + p.probability, 0)}%</Label>
                    <Input
                      type="number"
                      min={1}
                      max={100}
                      value={prize.probability}
                      onChange={(e) => updatePrize(prize.id, 'probability', parseInt(e.target.value) || 1)}
                      className="mt-1"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deletePrize(prize.id)}
                    disabled={prizes.length <= 2}
                    className="mt-2 text-red-500 hover:text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4 mr-1" />
                    Xóa
                  </Button>
                </div>
              ))}
            </div>
          </ScrollArea>
          <Separator className="my-4" />
          <div className="flex gap-2">
            <Button onClick={addPrize} variant="outline" className="flex-1">
              <Plus className="w-4 h-4 mr-2" />
              Thêm Giải
            </Button>
            <Button onClick={resetToDefault} variant="secondary" className="flex-1">
              <RotateCcw className="w-4 h-4 mr-2" />
              Reset Mặc Định
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Excel Modal */}
      <Dialog open={showImport} onOpenChange={(open) => !open && cancelImport()}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-white/95 backdrop-blur-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5" style={{ color: BRAND_PURPLE }} />
              Import từ Excel
            </DialogTitle>
            <DialogDescription>
              Tải lên file Excel để thêm giải thưởng hoặc danh sách người chơi
            </DialogDescription>
          </DialogHeader>

          {/* Mode Tabs */}
          <Tabs value={importMode} onValueChange={(v) => {
            setImportMode(v as 'players' | 'products')
            setImportPreview([])
            setImportErrors([])
            if (fileInputRef.current) {
              fileInputRef.current.value = ''
            }
          }}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="players">Danh sách người chơi</TabsTrigger>
              <TabsTrigger value="products">Danh sách sản phẩm</TabsTrigger>
            </TabsList>

            <TabsContent value="players" className="mt-4">
              <p className="text-sm text-gray-500 mb-2">
                File Excel chỉ cần 1 cột: <strong>Cột A</strong> = Tên người chơi
              </p>
              <p className="text-xs text-gray-400">
                Lưu ý: Danh sách hiện tại sẽ bị thay thế hoàn toàn bằng danh sách người chơi mới
              </p>
            </TabsContent>

            <TabsContent value="products" className="mt-4">
              <p className="text-sm text-gray-500 mb-2">
                File Excel có thể có tối đa 3 cột:
              </p>
              <ul className="text-xs text-gray-400 space-y-1">
                <li>• <strong>Cột A</strong> = Tên sản phẩm (bắt buộc)</li>
                <li>• <strong>Cột B</strong> = Màu sắc (tùy chọn, vd: #1475f7)</li>
                <li>• <strong>Cột C</strong> = Xác suất % (tùy chọn, vd: 10)</li>
              </ul>
            </TabsContent>
          </Tabs>

          {/* File Drop Zone */}
          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${isDragging
              ? 'border-blue-500 bg-blue-50'
              : 'border-gray-300 hover:border-gray-400'
              }`}
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            <Upload className="w-12 h-12 mx-auto text-gray-400 mb-4" />
            <p className="text-gray-600 mb-2">
              Kéo thả file Excel vào đây hoặc
            </p>
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
            >
              <Download className="w-4 h-4 mr-2" />
              Chọn file
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
            <p className="text-xs text-gray-400 mt-2">
              Hỗ trợ: .xlsx, .xls
            </p>
          </div>

          {/* Errors */}
          {importErrors.length > 0 && (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200">
              <div className="flex items-center gap-2 text-red-600 font-medium mb-2">
                <AlertCircle className="w-4 h-4" />
                Lỗi ({importErrors.length})
              </div>
              <ScrollArea className="h-24">
                <ul className="text-sm text-red-500 space-y-1">
                  {importErrors.map((error, index) => (
                    <li key={index}>• {error}</li>
                  ))}
                </ul>
              </ScrollArea>
            </div>
          )}

          {/* Preview Table */}
          {importPreview.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-medium flex items-center gap-2">
                  <Check className="w-4 h-4 text-green-500" />
                  Xem trước ({importPreview.length} mục)
                </h4>
                {importMode === 'products' && (
                  <p className="text-xs text-gray-500">
                    Tổng xác suất: {importPreview.reduce((s, p) => s + p.probability, 0)}%
                  </p>
                )}
              </div>
              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>Tên</TableHead>
                      <TableHead className="w-24">Màu sắc</TableHead>
                      {importMode === 'products' && (
                        <TableHead className="w-20">Xác suất</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {importPreview.slice(0, 10).map((prize, index) => (
                      <TableRow key={prize.id}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell className="font-medium">{prize.text}</TableCell>
                        <TableCell>
                          <div
                            className="w-6 h-6 rounded"
                            style={{ backgroundColor: prize.color }}
                          />
                        </TableCell>
                        {importMode === 'products' && (
                          <TableCell>{prize.probability}%</TableCell>
                        )}
                      </TableRow>
                    ))}
                    {importPreview.length > 10 && (
                      <TableRow>
                        <TableCell colSpan={importMode === 'products' ? 4 : 3} className="text-center text-gray-500">
                          ... và {importPreview.length - 10} mục khác
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3 pt-4">
            <Button
              variant="outline"
              onClick={cancelImport}
              className="flex-1"
            >
              <X className="w-4 h-4 mr-2" />
              Hủy
            </Button>
            <Button
              onClick={confirmImport}
              disabled={importPreview.length === 0}
              className="flex-1"
              style={{ backgroundColor: BRAND_BLUE }}
            >
              <Check className="w-4 h-4 mr-2" />
              Xác nhận Import ({importPreview.length} mục)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Custom Styles */}
      <style jsx global>{`
        @keyframes float {
          0%, 100% {
            transform: translateY(0px) rotate(0deg);
            opacity: 0.3;
          }
          50% {
            transform: translateY(-20px) rotate(180deg);
            opacity: 0.6;
          }
        }
        .animate-float {
          animation: float 5s ease-in-out infinite;
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          10%, 30%, 50%, 70%, 90% { transform: translateX(-5px); }
          20%, 40%, 60%, 80% { transform: translateX(5px); }
        }
        .animate-shake {
          animation: shake 0.5s ease-in-out;
        }
        @keyframes pulse-slow {
          0%, 100% {
            transform: scale(1);
            filter: drop-shadow(0 0 10px rgba(20, 117, 247, 0.5));
          }
          50% {
            transform: scale(1.05);
            filter: drop-shadow(0 0 20px rgba(108, 25, 239, 0.8));
          }
        }
        .animate-pulse-slow {
          animation: pulse-slow 3s ease-in-out infinite;
        }
      `}</style>
    </div>
  )
}
