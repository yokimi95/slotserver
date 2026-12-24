package engine

import (
	"math"
	"math/rand/v2"
	"testing"
)

func TestFestival(t *testing.T) {
	r := EmberPreview(100)
	if len(r.Frames) < 31 || r.Frames[0].Meters != nil || len(r.Frames[0].Grid[0]) != 3 {
		t.Fatal("missing festival")
	}
	rows, total := 4, festivalSpins
	var upgrades [4]bool
	var meters Meters
	var jack float64
	for i, f := range r.Frames {
		if i != f.FreeSpin || len(f.Grid) != 5 {
			t.Fatal(i)
		}
		if i == 0 {
			continue
		}
		if len(f.Grid[0]) != rows {
			t.Fatal("row growth", i, rows)
		}
		for _, col := range f.Grid {
			for _, v := range col {
				if v >= rowOrb {
					upgrades[v-rowOrb] = true
					if v == rowOrb {
						rows++
					} else {
						total += v - rowOrb
					}
				} else if v > cashOrb {
					tier := v - cashOrb
					meters[tier-1]++
					if meters[tier-1] == 3 {
						meters[tier-1] = 0
						jack += float64(prizes[tier])
					}
				}
			}
		}
		if total != f.SpinTotal || meters != *f.Meters {
			t.Fatal(i, meters, *f.Meters)
		}
		jack -= f.Wins.Jackpot()
		if jack != 0 {
			t.Fatal("incorrect jackpot")
		}
	}
	if upgrades != [4]bool{true, true, true, true} || rows != 6 || total != len(r.Frames)-1 || r.Paid != 9265 {
		t.Fatal("preview changed")
	}
}
func TestFestivalSets(t *testing.T) {
	for id, roll := range []int{46, 66, 77, 83} {
		var meters Meters
		f := Frame{Grid: [][]int{make([]int, 3)}, Meters: &meters}
		(&festival{}).collectStack(&f, 10000, 0, 0, 40, func(int) int { return roll })
		if f.Paid != int64(10000*prizes[id+1]) || meters != (Meters{}) {
			t.Fatal(id, f.Paid)
		}
	}
	for rows, lines := range emberPaths {
		seen := map[[5]int]bool{}
		for _, p := range lines {
			if seen[p] {
				t.Fatal("duplicate line", p)
			}
			for _, y := range p {
				if y < 0 || y >= rows {
					t.Fatal("invalid line", rows, p)
				}
			}
			seen[p] = true
		}
	}
}

func TestEmberExpectation(t *testing.T) {
	rng := rand.New(rand.NewPCG(42, 7))
	var sum, jack float64
	const trials = 500000
	for range trials {
		r := emberRound(100, rng.IntN)
		sum += float64(r.Paid) / 100
		var paid int64
		for _, f := range r.Frames {
			paid += f.Paid
			jack += f.Wins.Jackpot()
		}
		if paid != r.Paid {
			t.Fatal("frame mismatch")
		}
	}
	t.Log("expected variable, fixed", emberVariable, emberFixed, "sample", (sum-jack)/trials, jack/trials)
	if emberFixed >= .8*.9144 || math.Abs((sum-jack)/trials-emberVariable) > .04 || math.Abs(jack/trials-emberFixed) > .05 {
		t.Fatal("unexpected return")
	}
}

func TestEmberUpgrades(t *testing.T) {
	var weights [9]int
	for roll := 0; roll < 100; roll++ {
		weights[drawOrb(func(int) int { return roll })-cashOrb]++
	}
	if weights != orbWeights {
		t.Fatal(weights)
	}
	b := festival{4, 10}
	for _, id := range []int{17, 17, 18, 19, 20, 20} {
		if b.award(id, 1, 20) != id {
			t.Fatal(id)
		}
	}
	if b != (festival{6, 19}) || b.award(17, 2, 20) != cashOrb || b.award(19, 2, 20) != cashOrb || b.award(18, 19, 20) != 18 || b.award(18, 20, 20) != cashOrb {
		t.Fatal(b)
	}
	b = festival{4, 10}
	if b.award(17, 10, 20) != cashOrb || b.rows != 4 {
		t.Fatal("unused last-spin row")
	}
}

func TestEmberScatterRTP(t *testing.T) {
	if scatterEV.fixed >= 8 || scatterEV.variable <= 0 {
		t.Fatal("fixed awards exceed minimum target", scatterEV)
	}
	rng := rand.New(rand.NewPCG(10, 42))
	const trials = 60000
	var scaled int64
	var sum, jack float64
	for range trials {
		r := emberSeries(100, ScatterSpins, rng.IntN)
		if len(r.Frames) < 10 || len(r.Frames) > 20 || len(r.Frames[0].Grid[0]) != 4 || r.Frames[len(r.Frames)-1].SpinTotal != len(r.Frames) {
			t.Fatal("bad scatter size")
		}
		sum += float64(r.Paid) / 100
		for i, f := range r.Frames {
			if f.FreeSpin != i+1 || f.Meters == nil {
				t.Fatal("not a continuous feature")
			}
			jack += f.Wins.Jackpot()
		}
		paid := scaleAwards(r, scatterEV.factor(95, ScatterSpins), true)
		scaled += paid.Paid
		var total int64
		for _, frame := range paid.Frames {
			total += frame.Paid
		}
		if total != paid.Paid {
			t.Fatal("rounded payout mismatch")
		}
	}
	sample := float64(scaled) / (trials * 100 * ScatterSpins)
	t.Logf("95%% scatter target, %.3f%% simulated", 100*sample)
	if math.Abs(sample-.95) > .025 {
		t.Fatal("scatter RTP drift")
	}
	t.Log("scatter variable, fixed", scatterEV, "sample", (sum-jack)/trials, jack/trials)
	if math.Abs((sum-jack)/trials-scatterEV.variable) > .25 || math.Abs(jack/trials-scatterEV.fixed) > .4 {
		t.Fatal("unexpected return")
	}
	for _, target := range []float64{80, 92.25, 95, 99} {
		factor := scatterEV.factor(target, ScatterSpins)
		if factor <= 0 || math.Abs((factor*scatterEV.variable+scatterEV.fixed)/ScatterSpins-target/100) > 1e-10 {
			t.Fatal(target, factor)
		}
	}
}
