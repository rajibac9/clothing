from datetime import date
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounting.models import AccountMappingType, JournalEntryLine
from apps.accounting.services import set_account_mapping
from apps.accounting.tests.factories import make_account, make_fiscal_year, make_standard_chart_of_accounts, make_standard_mappings
from apps.accounts.models import User
from apps.expenses.models import Expense
from apps.payments.models import PaymentMethod
from apps.payments.services import get_or_create_payment, process_payment
from apps.roles.tests.factories import add_member, make_user
from apps.shipping.models import CourierStatement, Shipment, StatementLine
from apps.storefront.tests.factories import Site

from .test_shipping import Sender

TOTAL = Decimal("4620")


class CashCase(Sender, APITestCase):
    def setUp(self):
        self.open_shop()
        self.admin = User.objects.create_superuser(email="platform@example.com", password="x-Long-1234")

    def parcel(self, email="sita@example.com", state="Delivered"):
        order = self.place(email).sales_order
        r = self.send(order)
        self.assertEqual(r.data["data"]["state"], "booked", r.data)
        shipment = Shipment.objects.get(public_id=r.data["data"]["id"])
        if state:
            self.courier.orders[shipment.courier_order_id] = state
            self.call("post", f"shipments/{shipment.public_id}/check/")
            shipment.refresh_from_db()
        return shipment

    def line(self, shipment, received=TOTAL, fee="100", **more):
        return {"shipment": str(shipment.public_id), "received": str(received), "fee": str(fee), **more}

    def enter(self, *lines, reference="PND-77", user=None, **changes):
        body = {"courier": "pickndrop", "reference": reference, "paid_on": str(timezone.localdate()), "lines": lines, **changes}
        return self.call("post", "courier-statements/", body, user or self.admin)

    def waiting(self, **query):
        r = self.call("get", "courier-statements/parcels/?" + "&".join(f"{k}={v}" for k, v in {"courier": "pickndrop", **query}.items()), user=self.admin)
        return [(p["reference"], p["cash_due"], p["fee_expected"]) for p in r.data["data"]["parcels"]]

    def mine(self):
        data = self.call("get", "courier-cash/").data["data"]
        return tuple(data[k]["amount"] for k in ("on_the_way", "with_courier", "to_be_paid_out"))

    def assertSays(self, response, words, status=400):
        self.assertEqual(response.status_code, status, response.data)
        self.assertIn(words, str(response.data))


class StatementTests(CashCase):
    def test_from_the_riders_hand_to_the_shop(self):
        shipment = self.parcel(state="On the way")
        self.press_hand_over(shipment)
        self.assertEqual((self.waiting(), self.mine()), ([], ("4620.00", "0.00", "0.00")))
        self.courier.orders[shipment.courier_order_id] = "Delivered"
        self.call("post", f"shipments/{shipment.public_id}/check/")
        self.assertEqual((self.waiting(), self.mine()), ([(shipment.reference, "4620.00", "100.00")], ("0.00", "4620.00", "0.00")))

        r = self.enter(self.line(shipment))
        self.assertEqual((r.status_code, *(r.data["data"][k] for k in ("received", "fees")), len(r.data["data"]["lines"])), (201, "4620.00", "100.00", 1))
        self.assertEqual((self.waiting(), self.mine()), ([], ("0.00", "0.00", "4520.00")))
        payment = shipment.sales_order.payment
        self.assertEqual((payment.status, payment.amount_paid, payment.transactions.get().payment_method.code), ("paid", TOTAL, "COURIER"))
        expense = Expense.objects.get(business=self.site.business)
        self.assertEqual((expense.status, expense.total_amount, expense.category.name), ("paid", Decimal("100"), "Courier delivery fees"))

        due = self.call("get", "courier-payouts/due/", user=self.admin).data["data"]["shops"][0]
        self.assertEqual((due["amount"], due["parcels"]), ("4520.00", 1))
        pay = {"shop": str(due["shop"]), "amount": "4520.00", "paid_on": str(timezone.localdate()), "reference": "NIC-1"}
        self.assertEqual(self.call("post", "courier-payouts/", pay, self.admin).status_code, 201)
        self.assertSays(self.call("post", "courier-payouts/", pay, self.admin), "owed nothing")
        self.assertEqual(self.mine(), ("0.00", "0.00", "0.00"))
        self.assertEqual(self.call("get", "courier-cash/lines/").data["results"][0]["payout_reference"], "NIC-1")
        self.assertEqual(self.call("get", "courier-cash/").data["data"]["payouts"][0]["amount"], "4520.00")

    def press_hand_over(self, shipment):
        self.assertEqual(self.call("post", f"shipments/{shipment.public_id}/hand-over/").status_code, 200)

    def test_a_statement_and_a_parcel_count_once(self):
        shipment = self.parcel()
        self.assertEqual(self.enter(self.line(shipment)).status_code, 201)
        self.assertSays(self.enter(self.line(shipment), reference=" pnd-77 "), "already entered")
        self.assertSays(self.enter(self.line(shipment), reference="PND-78"), "they owe NPR 0.00")
        self.assertSays(self.enter(self.line(shipment), self.line(shipment), reference="PND-78"), "twice")
        self.assertEqual((CourierStatement.objects.count(), shipment.sales_order.payment.transactions.count()), (1, 1))

    def test_one_wrong_line_records_nothing(self):
        good, bad = self.parcel(), self.parcel("hari@example.com")
        self.assertSays(self.enter(self.line(good), self.line(bad, received="9000")), "they owe NPR 4620.00, not NPR 9000.00")
        self.assertSays(self.enter(self.line(good), self.line(bad, received="4000")), "NPR 620.00 short")
        self.assertFalse(CourierStatement.objects.exists() or StatementLine.objects.exists() or Expense.objects.exists())
        self.assertFalse(hasattr(good.sales_order, "payment"))

    def test_what_they_still_owe_comes_on_a_later_statement(self):
        shipment = self.parcel()
        self.enter(self.line(shipment, received="4000", shortfall="owed"))
        self.assertEqual((self.waiting(), shipment.sales_order.payment.status), ([(shipment.reference, "620.00", "0.00")], "partially_paid"))
        self.assertEqual(self.enter(self.line(shipment, received="620", fee="0"), reference="PND-78").status_code, 201)
        shipment.sales_order.payment.refresh_from_db()
        self.assertEqual((self.waiting(), shipment.sales_order.payment.status, self.mine()[2]), ([], "paid", "4520.00"))

    def test_what_they_lost_is_the_shops_loss_not_the_shoppers(self):
        shipment = self.parcel()
        self.enter(self.line(shipment, received="4000", shortfall="lost"))
        self.assertEqual((self.waiting(), shipment.sales_order.payment.status, self.mine()[2]), ([], "paid", "3900.00"))
        spent = Expense.objects.values_list("category__name", "total_amount").order_by("total_amount")
        self.assertEqual(list(spent), [("Courier delivery fees", Decimal("100")), ("Cash lost by the courier", Decimal("620"))])

    def test_a_shopper_who_paid_the_shop_instead(self):
        shipment = self.parcel()
        payment = get_or_create_payment(tenant=self.site.tenant, sales_order=shipment.sales_order)
        cash, _ = PaymentMethod.objects.get_or_create(code="CASH", tenant=None, defaults={"name": "Cash", "method_type": "cash"})
        process_payment(payment=payment, payment_method=cash, amount=TOTAL)
        self.assertEqual(self.enter(self.line(shipment, received="0", shortfall="direct")).status_code, 201)
        self.assertEqual((self.waiting(), self.mine()[2]), ([], "-100.00"))
        due = self.call("get", "courier-payouts/due/", user=self.admin).data["data"]["shops"][0]
        pay = {"shop": str(due["shop"]), "amount": "0", "paid_on": str(timezone.localdate()), "reference": "x"}
        self.assertSays(self.call("post", "courier-payouts/", pay, self.admin), "owed nothing")

        # and one who paid both of them: the money is real, so it is recorded and shown
        other = self.parcel("hari@example.com")
        payment = get_or_create_payment(tenant=self.site.tenant, sales_order=other.sales_order)
        process_payment(payment=payment, payment_method=cash, amount=Decimal("1000"))
        r = self.enter(self.line(other), reference="PND-78")
        self.assertEqual((r.status_code, r.data["data"]["lines"][0]["paid_twice"]), (201, "1000.00"))
        payment.refresh_from_db()
        self.assertEqual((payment.status, self.mine()[2]), ("paid", "4420.00"))

    def test_a_returned_parcel_only_costs_its_fee(self):
        shipment = self.parcel(state="Returned")
        self.assertEqual(self.waiting(), [(shipment.reference, "0.00", "100.00")])
        self.assertSays(self.enter(self.line(shipment, received="100")), "they owe NPR 0.00")
        self.assertEqual(self.enter(self.line(shipment, received="0", fee="60")).status_code, 201)
        self.assertEqual((self.waiting(), self.mine()[2]), ([], "-60.00"))
        self.assertFalse(hasattr(shipment.sales_order, "payment"))

    def test_paying_for_a_parcel_proves_it_arrived(self):
        shipment = self.parcel(state=None)
        self.assertEqual((self.waiting(), len(self.waiting(on_the_way="true"))), ([], 1))
        self.assertSays(self.enter(self.line(shipment, received="0", shortfall="owed")), "not delivered yet")
        self.assertEqual(self.enter(self.line(shipment)).status_code, 201)
        shipment.refresh_from_db()
        shipment.sales_order.refresh_from_db()
        self.assertEqual((shipment.state, shipment.sales_order.status, shipment.sales_order.payment.status), ("delivered", "fulfilled", "paid"))
        self.assertIsNotNone(shipment.delivered_at)

    def test_who_may_do_what(self):
        shipment = self.parcel()
        self.assertEqual(self.enter(self.line(shipment), user=self.site.owner).status_code, 403)
        for path in ("courier-statements/", "courier-statements/parcels/?courier=pickndrop", "courier-payouts/", "courier-payouts/due/"):
            self.assertEqual(self.call("get", path).status_code, 403, path)
        self.enter(self.line(shipment))
        other = Site()
        for path in ("courier-cash/parcels/", "courier-cash/lines/"):
            self.assertEqual(self.call("get", path, user=other.owner, tenant=other.tenant).data["count"], 0, path)
        self.assertEqual(self.call("get", "courier-cash/", user=other.owner, tenant=other.tenant).data["data"]["to_be_paid_out"]["amount"], "0.00")
        packer = make_user()
        add_member(self.site.tenant, packer)
        self.assertEqual(self.call("get", "courier-cash/", user=packer).status_code, 403)

    def test_bad_input(self):
        shipment = self.parcel()
        self.assertSays(self.enter(self.line(shipment), paid_on="2999-01-01"), "still to come")
        self.assertSays(self.enter(self.line(shipment), courier="ncm"), "not sent with Nepal Can Move")
        self.assertSays(self.enter(), "empty")
        self.assertSays(self.enter(self.line(shipment, received="-1")), "greater than or equal to 0")

    def test_a_payout_of_the_wrong_sum_is_refused(self):
        self.enter(self.line(self.parcel()))
        pay = {"shop": str(self.site.tenant.public_id), "amount": "4520.00", "paid_on": str(timezone.localdate()), "reference": "NIC-1"}
        self.enter(self.line(self.parcel("hari@example.com")), reference="PND-78")
        self.assertSays(self.call("post", "courier-payouts/", pay, self.admin), "now owed NPR 9040.00")


class BooksTests(CashCase):
    def setUp(self):
        super().setUp()
        year = timezone.localdate().year
        make_fiscal_year(self.site.tenant, self.site.business, start_date=date(year, 1, 1), end_date=date(year, 12, 31))
        self.accounts = make_standard_chart_of_accounts(self.site.business)
        make_standard_mappings(self.site.tenant, self.accounts)

    def balance(self, account):
        sums = JournalEntryLine.objects.filter(account=account).aggregate(d=Sum("debit"), c=Sum("credit"))
        return (sums["d"] or 0) - (sums["c"] or 0)

    def balances(self, *names):
        return [self.balance(self.accounts[n]) for n in names]

    def settle_and_pay(self):
        self.enter(self.line(self.parcel()))
        yield
        pay = {"shop": str(self.site.tenant.public_id), "amount": "4520.00", "paid_on": str(timezone.localdate()), "reference": "NIC-1"}
        self.assertEqual(self.call("post", "courier-payouts/", pay, self.admin).status_code, 201)
        yield

    def test_nobody_owes_anything_at_the_end(self):
        """The delivery fee is part of what the shopper owed, so paying it leaves nothing over."""
        for _ in self.settle_and_pay():
            self.assertEqual(self.balances("ar", "revenue", "bank"), [0, -TOTAL, Decimal("4520")])

    def test_money_on_its_way_can_have_its_own_account(self):
        self.accounts["courier"] = make_account(self.site.business, "1090", "Cash with the courier")
        set_account_mapping(tenant=self.site.tenant, mapping_type=AccountMappingType.COURIER_CASH, account=self.accounts["courier"])
        steps = self.settle_and_pay()
        next(steps)
        self.assertEqual(self.balances("ar", "courier", "bank"), [0, Decimal("4520"), 0])
        next(steps)
        self.assertEqual(self.balances("ar", "courier", "bank"), [0, 0, Decimal("4520")])
