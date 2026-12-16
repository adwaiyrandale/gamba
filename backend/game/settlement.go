package game

import "github.com/adwaiy/gamba/store"

// MinTransfers computes the minimum set of transfers to settle debts.
// nets maps playerID → net paise (positive = winner, negative = loser).
// Sum of all nets must be 0.
func MinTransfers(nets map[string]int) []store.Transfer {
	type entry struct {
		id  string
		val int
	}

	var winners, losers []entry
	for id, n := range nets {
		if n > 0 {
			winners = append(winners, entry{id, n})
		} else if n < 0 {
			losers = append(losers, entry{id, -n})
		}
	}

	var transfers []store.Transfer
	w, l := 0, 0
	for w < len(winners) && l < len(losers) {
		amount := winners[w].val
		if losers[l].val < amount {
			amount = losers[l].val
		}
		transfers = append(transfers, store.Transfer{
			From:   losers[l].id,
			To:     winners[w].id,
			Amount: amount,
		})
		winners[w].val -= amount
		losers[l].val -= amount
		if winners[w].val == 0 {
			w++
		}
		if losers[l].val == 0 {
			l++
		}
	}
	return transfers
}
